-- Keep catalog and legacy fields intact, but introduce a distinct verified personal review.
-- Existing entries intentionally start unrated and without a personal comment.
alter table public.collection_items
  add column personal_rating smallint,
  add column personal_comment text,
  add constraint collection_items_personal_rating_range check (personal_rating between 1 and 10),
  add constraint collection_items_personal_comment_length check (char_length(personal_comment) <= 1000);

create or replace function public.moderator_collection_write(p_channel_id text,p_moderator_id text,p_action text,p_item_id uuid,p_values jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  changed public.collection_items%rowtype;
begin
  perform 1 from public.streamers where twitch_user_id=p_channel_id and access_status='approved' for share;
  if not found then raise exception 'MODERATOR_ACCESS_DENIED' using errcode='42501'; end if;
  perform 1 from public.collection_moderators where channel_id=p_channel_id and moderator_id=p_moderator_id for share;
  if not found then raise exception 'MODERATOR_ACCESS_DENIED' using errcode='42501'; end if;
  if p_action='insert' then
    insert into public.collection_items(twitch_user_id,item_type,title,external_source,external_id,cover_url,metadata,personal_rating,personal_comment)
      values(p_channel_id,p_values->>'item_type',p_values->>'title',p_values->>'external_source',p_values->>'external_id',p_values->>'cover_url',coalesce(p_values->'metadata','{}'::jsonb),(p_values->>'personal_rating')::smallint,p_values->>'personal_comment')
      returning * into changed;
  elsif p_action='update' then
    update public.collection_items c set
      title=coalesce(p_values->>'title',c.title),
      item_type=coalesce(p_values->>'item_type',c.item_type),
      external_source=coalesce(p_values->>'external_source',c.external_source),
      external_id=case when p_values ? 'external_id' then p_values->>'external_id' else c.external_id end,
      cover_url=case when p_values ? 'cover_url' then p_values->>'cover_url' else c.cover_url end,
      metadata=case when p_values ? 'metadata' then p_values->'metadata' else c.metadata end,
      personal_rating=case when p_values ? 'personal_rating' then (p_values->>'personal_rating')::smallint else c.personal_rating end,
      personal_comment=case when p_values ? 'personal_comment' then p_values->>'personal_comment' else c.personal_comment end,
      updated_at=now()
      where c.twitch_user_id=p_channel_id and c.id=p_item_id returning * into changed;
  elsif p_action='delete' then
    delete from public.collection_items c where c.twitch_user_id=p_channel_id and c.id=p_item_id returning * into changed;
  else
    raise exception 'INVALID_ACTION' using errcode='22023';
  end if;
  if changed.id is null then return null; end if;
  insert into public.moderator_activity(channel_id,moderator_id,item_id,action) values(p_channel_id,p_moderator_id,changed.id,p_action);
  return to_jsonb(changed);
end;
$$;
revoke all on function public.moderator_collection_write(text,text,text,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.moderator_collection_write(text,text,text,uuid,jsonb) to service_role;
