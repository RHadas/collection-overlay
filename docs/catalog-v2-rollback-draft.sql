-- REVIEW ONLY. Reversible schema narrowing only if NO V2 identities exist.
-- First turn feature flags OFF and retain a verified backup. Do not execute
-- against the production/moderation DB. Keep health/control/limits tables plus
-- their counters; old code ignores them. Never delete or rewrite collection data.
begin;
lock table public.collection_items in share row exclusive mode;
do $$ begin
 if exists(select from public.collection_items where external_source not in ('rawg','tmdb','manual') or
 (metadata->'catalog_ids') ?| array['igdb','steam','omdb','wikidata']) then
  raise exception 'CATALOG_V2_ROLLBACK_BLOCKED_BY_NEW_IDENTITIES';
 end if;
end $$;
drop trigger if exists sc_catalog_v2_guard_duplicate on public.collection_items;
drop function if exists public.sc_catalog_v2_guard_duplicate();
drop index if exists public.collection_items_link_rawg,public.collection_items_link_igdb,public.collection_items_link_steam,public.collection_items_link_tmdb,public.collection_items_link_omdb,public.collection_items_link_wikidata;
alter table public.collection_items drop constraint collection_items_external_source_check;
alter table public.collection_items add constraint collection_items_external_source_check check (external_source in ('rawg','tmdb','manual'));
commit;
