-- REVIEW ONLY. Not executed. Apply after catalog-v2-schema-draft.sql in isolated Postgres.
-- Serialize identity-changing collection writes per owner/type, not all users.
-- The primary and linked-ID unique indexes remain the first line of defense.
-- This guard is deliberately conservative; it does not delete or rewrite records.
begin;
create or replace function public.sc_catalog_v2_guard_duplicate()
returns trigger language plpgsql security invoker
set search_path = pg_catalog, public
as $$
declare
 incoming_ids jsonb;
 incoming_date text;
 incoming_year text;
begin
 if tg_op='UPDATE' then
   -- Do not block edits to reviews, cover URLs, or unrelated legacy metadata.
   if (old.twitch_user_id,old.item_type,old.title,old.external_source,old.external_id,
       old.metadata->'catalog_ids',old.metadata->>'original_title',
       old.metadata->>'released',old.metadata->>'release_date',old.metadata->>'year')
      is not distinct from
      (new.twitch_user_id,new.item_type,new.title,new.external_source,new.external_id,
       new.metadata->'catalog_ids',new.metadata->>'original_title',
       new.metadata->>'released',new.metadata->>'release_date',new.metadata->>'year') then
     return new;
   end if;
 end if;

 -- All inserts and identity updates use the same transaction-scoped lock.
 -- Test READ COMMITTED semantics, contention and deadlock retries before release.
 if current_setting('transaction_isolation') not in ('read committed','read uncommitted') then
   raise exception using errcode='40001',message='CATALOG_REQUIRES_READ_COMMITTED';
 end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
   'sc-catalog-v2:' || new.twitch_user_id::text || ':' || new.item_type::text,0));
 incoming_ids := (case when jsonb_typeof(new.metadata->'catalog_ids')='object'
      then new.metadata->'catalog_ids' else '{}'::jsonb end)
      || (case when new.external_source<>'manual' and new.external_id is not null
      then jsonb_build_object(new.external_source::text,new.external_id) else '{}'::jsonb end);
 incoming_date := coalesce(nullif(new.metadata->>'released',''),new.metadata->>'release_date');
 incoming_year := substring(coalesce(nullif(incoming_date,''),new.metadata->>'year') from '^[0-9]{4}');

 if exists (
   select 1
   from public.collection_items existing
   cross join lateral (select
     (case when jsonb_typeof(existing.metadata->'catalog_ids')='object'
       then existing.metadata->'catalog_ids' else '{}'::jsonb end)
       || (case when existing.external_source<>'manual' and existing.external_id is not null
         then jsonb_build_object(existing.external_source::text,existing.external_id) else '{}'::jsonb end) as ids,
     coalesce(nullif(existing.metadata->>'released',''),existing.metadata->>'release_date') as release_date
   ) as candidate
   where existing.twitch_user_id=new.twitch_user_id
     and existing.item_type=new.item_type
     and existing.id is distinct from new.id
     -- Do not merge competing IDs from the same provider.
     and not exists (
       select 1 from jsonb_each_text(incoming_ids) as l(key,value)
       join jsonb_each_text(candidate.ids) as r(key,value) on r.key=l.key
       where l.value is distinct from r.value)
     and (
       exists (
         select 1 from jsonb_each_text(incoming_ids) as l(key,value)
         join jsonb_each_text(candidate.ids) as r(key,value)
           on r.key=l.key and r.value=l.value)
       or (
         -- Exact normalized title (or original title); no fuzzy identity inference.
         exists (
           select 1 from unnest(array[new.title,new.metadata->>'original_title']) as a(title)
           cross join unnest(array[existing.title,existing.metadata->>'original_title']) as b(title)
           where nullif(lower(regexp_replace(btrim(normalize(a.title, NFC)),'[[:space:]]+',' ','g')),'')=nullif(lower(regexp_replace(btrim(normalize(b.title, NFC)),'[[:space:]]+',' ','g')),''))
         and (
           ( (new.external_source='manual' or existing.external_source='manual')
             and (incoming_year is null or
                  substring(coalesce(nullif(candidate.release_date,''),existing.metadata->>'year') from '^[0-9]{4}') is null
                  or incoming_year=substring(coalesce(nullif(candidate.release_date,''),existing.metadata->>'year') from '^[0-9]{4}')))
           or ( new.external_source<>existing.external_source
             and incoming_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
             and incoming_date=candidate.release_date)
         )
       )
     )
 ) then
   raise exception using errcode='23505',message='CATALOG_DUPLICATE_IDENTITY';
 end if;
 return new;
end;
$$;
revoke all on function public.sc_catalog_v2_guard_duplicate() from public, anon, authenticated;
grant execute on function public.sc_catalog_v2_guard_duplicate() to service_role;
create trigger sc_catalog_v2_guard_duplicate
before insert or update on public.collection_items
for each row execute function public.sc_catalog_v2_guard_duplicate();
commit;
-- Rollback: DROP TRIGGER sc_catalog_v2_guard_duplicate ON public.collection_items;
-- DROP FUNCTION public.sc_catalog_v2_guard_duplicate();
-- Test simultaneous writes (same and different owners), moderator RPC, legacy edits, 
-- distinct release years, conflicting IDs, NULL metadata, permissions, rollback and performance.
