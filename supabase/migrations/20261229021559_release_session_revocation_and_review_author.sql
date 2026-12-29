-- Private, revocable login sessions. Only hashes of random session ids are stored.
create table private.sc_sessions (
  session_hash text primary key check (session_hash ~ '^[0-9a-f]{64}$'),
  twitch_user_id text not null check (twitch_user_id ~ '^[0-9]{1,32}$'),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table private.sc_sessions enable row level security;
revoke all on private.sc_sessions from public, anon, authenticated;
grant select,insert,delete on private.sc_sessions to service_role;
create index sc_sessions_expiry_idx on private.sc_sessions(expires_at);
create policy sc_sessions_service_only on private.sc_sessions for all to service_role using (true) with check (true);
create function public.sc_session_open(p_session_hash text,p_user_id text,p_exp timestamptz)
returns void language plpgsql security invoker set search_path = '' as $$
begin
  if p_exp <= now() or p_exp > now() + interval '7 days' then raise exception 'INVALID_SESSION_EXPIRY'; end if;
  delete from private.sc_sessions where expires_at <= now();
  insert into private.sc_sessions(session_hash,twitch_user_id,expires_at) values(p_session_hash,p_user_id,p_exp);
end; $$;
create function public.sc_session_active(p_session_hash text,p_user_id text)
returns boolean language sql stable security invoker set search_path = '' as $$
 select exists(select 1 from private.sc_sessions where session_hash=p_session_hash and twitch_user_id=p_user_id and expires_at>now());
$$;
create function public.sc_session_revoke(p_session_hash text,p_user_id text)
returns void language sql security invoker set search_path = '' as $$
 delete from private.sc_sessions where session_hash=p_session_hash and twitch_user_id=p_user_id;
$$;
revoke all on function public.sc_session_open(text,text,timestamptz),public.sc_session_active(text,text),public.sc_session_revoke(text,text) from public,anon,authenticated;
grant execute on function public.sc_session_open(text,text,timestamptz),public.sc_session_active(text,text),public.sc_session_revoke(text,text) to service_role;
-- Reviewer-visible author comes only from the authenticated Twitch identity.
alter table public.collection_items add column personal_comment_author text,
  add constraint collection_items_comment_author_format check (personal_comment_author ~ '^[a-zA-Z0-9_]{1,25}$'),
  add constraint collection_items_comment_author_requires_comment check (personal_comment_author is null or personal_comment is not null);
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
    insert into public.collection_items(twitch_user_id,item_type,title,external_source,external_id,cover_url,metadata,personal_rating,personal_comment,personal_comment_author)
      values(p_channel_id,p_values->>'item_type',p_values->>'title',p_values->>'external_source',p_values->>'external_id',p_values->>'cover_url',coalesce(p_values->'metadata','{}'::jsonb),(p_values->>'personal_rating')::smallint,p_values->>'personal_comment',p_values->>'personal_comment_author')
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
      personal_comment_author=case when p_values ? 'personal_comment' then p_values->>'personal_comment_author' else c.personal_comment_author end,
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
