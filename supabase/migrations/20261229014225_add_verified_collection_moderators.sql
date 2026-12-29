create table public.collection_moderators (
  channel_id text not null references public.streamers(twitch_user_id) on delete cascade,
  moderator_id text not null check (moderator_id ~ '^[0-9]{1,32}$'),
  twitch_login text not null,
  display_name text not null,
  granted_at timestamptz not null default now(),
  primary key (channel_id, moderator_id),
  check (channel_id <> moderator_id)
);
create index collection_moderators_actor_idx on public.collection_moderators(moderator_id);
alter table public.collection_moderators enable row level security;
revoke all on public.collection_moderators from public, anon, authenticated;
grant select, insert, update, delete on public.collection_moderators to service_role;
create policy collection_moderators_service_only on public.collection_moderators for all to service_role using (true) with check (true);

create table public.moderator_activity (
  id uuid primary key default gen_random_uuid(),
  channel_id text not null references public.streamers(twitch_user_id) on delete cascade,
  moderator_id text not null,
  item_id uuid not null,
  action text not null check (action in ('insert','update','delete')),
  created_at timestamptz not null default now()
);
create index moderator_activity_channel_time_idx on public.moderator_activity(channel_id,created_at desc);
alter table public.moderator_activity enable row level security;
revoke all on public.moderator_activity from public, anon, authenticated, service_role;
grant select, insert on public.moderator_activity to service_role;
create policy moderator_activity_service_only on public.moderator_activity for all to service_role using (true) with check (true);

-- Only the trusted backend calls this, after checking Twitch membership.
-- Lock channel and grant so revocation cannot race a later collection write.
create function public.moderator_collection_write(p_channel_id text,p_moderator_id text,p_action text,p_item_id uuid,p_values jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  changed public.collection_items%rowtype;
begin
  perform 1 from public.streamers where twitch_user_id=p_channel_id and access_status='approved' for share;
  if not found then raise exception 'MODERATOR_ACCESS_DENIED' using errcode='42501'; end if;
  perform 1 from public.collection_moderators where channel_id=p_channel_id and moderator_id=p_moderator_id for share;
  if not found then raise exception 'MODERATOR_ACCESS_DENIED' using errcode='42501'; end if;
  if p_action='insert' then
    insert into public.collection_items(twitch_user_id,item_type,title,external_source,external_id,cover_url,metadata)
      values(p_channel_id,p_values->>'item_type',p_values->>'title',p_values->>'external_source',p_values->>'external_id',p_values->>'cover_url',coalesce(p_values->'metadata','{}'::jsonb))
      returning * into changed;
  elsif p_action='update' then
    update public.collection_items c set
      title=coalesce(p_values->>'title',c.title),
      item_type=coalesce(p_values->>'item_type',c.item_type),
      external_source=coalesce(p_values->>'external_source',c.external_source),
      external_id=case when p_values ? 'external_id' then p_values->>'external_id' else c.external_id end,
      cover_url=case when p_values ? 'cover_url' then p_values->>'cover_url' else c.cover_url end,
      metadata=case when p_values ? 'metadata' then p_values->'metadata' else c.metadata end,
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
