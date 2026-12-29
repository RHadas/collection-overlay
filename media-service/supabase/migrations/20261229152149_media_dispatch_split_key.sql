-- No key material in this migration. Supabase-managed Vault grants cannot be
-- revoked by postgres; split key material so a Data API role cannot derive it.
begin;
create table sc_media_private.dispatch_material (
  id integer primary key check (id=1),
  key_share text not null check (key_share ~ '^[a-f0-9]{64}$')
);
alter table sc_media_private.dispatch_material enable row level security;
revoke all on sc_media_private.dispatch_material from public, anon, authenticated, service_role;
create or replace function sc_media_private.request_review(p_id uuid, p_revision text)
returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_key text;
  v_vault text;
  v_share text;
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
  select decrypted_secret into v_vault
  from vault.decrypted_secrets where name='sc_media_dispatch_v1';
  select key_share into v_share from sc_media_private.dispatch_material where id=1;
  if v_vault is null or v_vault !~ '^[a-f0-9]{64}$' or v_share is null or v_share !~ '^[a-f0-9]{64}$' then
    raise exception 'DISPATCH_NOT_CONFIGURED';
  end if;
  -- Managed Vault grants include service_role; only postgres can read the second share.
  v_key := encode(sha256(convert_to(v_vault || v_share, 'UTF8')), 'hex');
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
commit;
