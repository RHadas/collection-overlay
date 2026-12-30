-- REVIEW ONLY. Optional, isolated six-row cumulative passive telemetry.
begin;
create table if not exists public.sc_catalog_health (
 source text primary key check(source in ('rawg','igdb','steam','tmdb','omdb','wikidata')),
 attempts bigint not null default 0 check(attempts>=0),
 successes bigint not null default 0 check(successes>=0),
 errors bigint not null default 0 check(errors>=0),
 timeouts bigint not null default 0 check(timeouts>=0),
 rate_limited bigint not null default 0 check(rate_limited>=0),
 not_ready bigint not null default 0 check(not_ready>=0),
 cache_hits bigint not null default 0 check(cache_hits>=0),
 total_ms bigint not null default 0 check(total_ms>=0),
 last_outcome text check(last_outcome in ('ok','error','timeout','rate_limited','not_ready')),
 last_at timestamptz,
 check(attempts=successes+errors+timeouts+rate_limited+not_ready)
);
alter table public.sc_catalog_health enable row level security;
revoke all on public.sc_catalog_health from public,anon,authenticated;
grant select,insert,update on public.sc_catalog_health to service_role;
create policy sc_catalog_health_service_only on public.sc_catalog_health for all to service_role using(true) with check(true);
create or replace function public.sc_record_catalog_health(observations jsonb)
returns void language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
 if jsonb_typeof(observations) is distinct from 'array' or jsonb_array_length(observations)>6 then raise exception 'INVALID_HEALTH_BATCH'; end if;
 if exists(select from jsonb_to_recordset(observations) as r(source text,attempts bigint,successes bigint,errors bigint,timeouts bigint,rate_limited bigint,not_ready bigint,cache_hits bigint,total_ms bigint,last_outcome text,last_at timestamptz)
 where source is null or source not in ('rawg','igdb','steam','tmdb','omdb','wikidata')
 or attempts is null or attempts not between 0 and 80 or cache_hits is null or cache_hits not between 0 and 80
 or total_ms is null or total_ms not between 0 and attempts*6000
 or successes is null or errors is null or timeouts is null or rate_limited is null or not_ready is null
 or least(successes,errors,timeouts,rate_limited,not_ready)<0 or attempts<>successes+errors+timeouts+rate_limited+not_ready
 or (attempts>0 and (last_at is null or last_outcome is null or last_at>now()+interval '1 minute'))
 or (attempts=0 and (last_at is not null or last_outcome is not null))) then raise exception 'INVALID_HEALTH_RECORD'; end if;
 insert into public.sc_catalog_health as h select *
 from jsonb_to_recordset(observations) as r(source text,attempts bigint,successes bigint,errors bigint,timeouts bigint,rate_limited bigint,not_ready bigint,cache_hits bigint,total_ms bigint,last_outcome text,last_at timestamptz) order by source
 on conflict(source) do update set
 attempts=h.attempts+excluded.attempts,successes=h.successes+excluded.successes,errors=h.errors+excluded.errors,
 timeouts=h.timeouts+excluded.timeouts,rate_limited=h.rate_limited+excluded.rate_limited,not_ready=h.not_ready+excluded.not_ready,
 cache_hits=h.cache_hits+excluded.cache_hits,total_ms=h.total_ms+excluded.total_ms,
 last_outcome=case when excluded.last_at is not null and (h.last_at is null or excluded.last_at>=h.last_at) then excluded.last_outcome else h.last_outcome end,
 last_at=greatest(h.last_at,excluded.last_at);
end $$;
revoke all on function public.sc_record_catalog_health(jsonb) from public,anon,authenticated;
grant execute on function public.sc_record_catalog_health(jsonb) to service_role;
commit;
