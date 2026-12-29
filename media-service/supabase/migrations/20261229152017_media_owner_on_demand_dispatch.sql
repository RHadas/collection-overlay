-- Dedicated Media Center database only (npdgmelpfwgghqkofqev).
-- No token is stored in this migration; provision the signing key separately.
begin;
create extension if not exists pg_net with schema extensions;
create schema sc_media_private;
revoke all on schema sc_media_private from public, anon, authenticated, service_role;

-- This isolated project does not use net or Vault from the Data API.
revoke all on schema net from public, anon, authenticated, service_role;
revoke all on all tables in schema net from public, anon, authenticated, service_role;
revoke all on all sequences in schema net from public, anon, authenticated, service_role;
revoke all on all functions in schema net from public, anon, authenticated, service_role;
revoke all on vault.decrypted_secrets from public, anon, authenticated, service_role;
revoke all on vault.secrets from public, anon, authenticated, service_role;

create function sc_media_private.request_review(p_id uuid, p_revision text)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_key text;
  v_issued bigint;
  v_sig text;
  v_req bigint;
begin
  if p_id is null or p_revision is null or p_revision !~ '^[a-f0-9]{16}$' then
    raise exception 'INVALID_DISPATCH';
  end if;
  if not exists (
    select 1 from public.sc_media_settings
    where id=1 and owner_chat_id is not null and channel_id is not null
  ) then raise exception 'PAIR_REQUIRED'; end if;
  if not exists (
    select 1 from public.sc_media_posts
    where id=p_id and revision=p_revision and status='draft'
      and not release_only and not release_confirmed
  ) then raise exception 'DISPATCH_DRAFT_NOT_ELIGIBLE'; end if;
  select decrypted_secret into v_key
  from vault.decrypted_secrets where name='sc_media_dispatch_v1';
  if v_key is null or v_key !~ '^[a-f0-9]{64}$' then
    raise exception 'DISPATCH_NOT_CONFIGURED';
  end if;
  v_issued := floor(extract(epoch from clock_timestamp()))::bigint;
  v_sig := encode(extensions.hmac(
    'sc-media-dispatch-v1|' || p_id::text || '|' || p_revision || '|' || v_issued::text,
    v_key,'sha256'), 'hex');
  select net.http_post(
    url := 'https://streamer-collection-media.vercel.app/api/media?dispatch=1',
    body := jsonb_build_object('id',p_id::text,'revision',p_revision,'issued_at',v_issued),
    headers := jsonb_build_object('Content-Type','application/json','x-sc-dispatch-signature',v_sig),
    timeout_milliseconds := 25000
  ) into v_req;
  return v_req;
end;
$$;
revoke all on function sc_media_private.request_review(uuid,text) from public, anon, authenticated, service_role;
grant usage on schema sc_media_private to postgres;
grant execute on function sc_media_private.request_review(uuid,text) to postgres;
commit;
