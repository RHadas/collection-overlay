create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;

create unlogged table if not exists private.api_rate_limits (
  bucket_key text primary key check (length(bucket_key) between 1 and 128),
  window_started_at timestamptz not null,
  request_count integer not null check (request_count >= 0)
);
create index if not exists api_rate_limits_window_started_at_idx
  on private.api_rate_limits (window_started_at);
alter table private.api_rate_limits enable row level security;
revoke all on table private.api_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on table private.api_rate_limits to service_role;

create or replace function public.consume_api_rate_limit(
  p_bucket_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_count integer;
  v_now timestamptz := pg_catalog.now();
begin
  if p_bucket_key is null or pg_catalog.length(p_bucket_key) < 1
     or pg_catalog.length(p_bucket_key) > 128
     or p_limit is null or p_limit < 1 or p_limit > 10000
     or p_window_seconds is null or p_window_seconds < 1 or p_window_seconds > 86400 then
    raise exception 'INVALID_RATE_LIMIT_ARGUMENTS';
  end if;

  delete from private.api_rate_limits
  where window_started_at < v_now - interval '24 hours';

  insert into private.api_rate_limits (bucket_key, window_started_at, request_count)
  values (p_bucket_key, v_now, 1)
  on conflict (bucket_key) do update
    set window_started_at = case
          when private.api_rate_limits.window_started_at <= v_now - pg_catalog.make_interval(secs => p_window_seconds)
            then v_now
          else private.api_rate_limits.window_started_at
        end,
        request_count = case
          when private.api_rate_limits.window_started_at <= v_now - pg_catalog.make_interval(secs => p_window_seconds)
            then 1
          else private.api_rate_limits.request_count + 1
        end
  returning request_count into v_count;

  return v_count <= p_limit;
end;
$$;

revoke all on function public.consume_api_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_api_rate_limit(text, integer, integer) to service_role;
