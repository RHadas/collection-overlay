-- REVIEW ONLY. Service-role admission control, enabled separately.
-- These are conservative TEST budgets, not provider-contract quotas.
begin;
create table public.sc_catalog_limits (
 source text primary key check(source in ('rawg','tmdb','igdb','igdb_auth','omdb','wikidata')),
 window_ms integer not null check(window_ms between 1000 and 60000),
 max_starts integer not null check(max_starts between 1 and 8),
 max_inflight integer not null check(max_inflight between 1 and 8),
 daily_budget integer not null check(daily_budget between 1 and 100000),
 budget_day date not null default (now() at time zone 'UTC')::date,
 admitted_today integer not null default 0 check(admitted_today>=0),
 denied_today bigint not null default 0 check(denied_today>=0),
 starts jsonb not null default '[]'::jsonb check(jsonb_typeof(starts)='array'),
 cooldown_until timestamptz not null default '-infinity',
 leases jsonb not null default '{}'::jsonb check(jsonb_typeof(leases)='object')
);
insert into public.sc_catalog_limits(source,window_ms,max_starts,max_inflight,daily_budget) values
 ('rawg',1100,1,2,500),('tmdb',1000,4,4,5000),('igdb',1000,3,8,1500),
 ('igdb_auth',5000,1,1,100),('omdb',1100,1,2,500),('wikidata',1000,2,2,1500);
alter table public.sc_catalog_limits enable row level security;
revoke all on public.sc_catalog_limits from public,anon,authenticated;
grant select,update on public.sc_catalog_limits to service_role;
create policy sc_catalog_limits_service_only on public.sc_catalog_limits for all to service_role using(true) with check(true);
-- Each source has exactly one row. Lock before reading, use the DB clock, no
-- queue, no unbounded per-request table. Expired leases recover crashed workers.
create function public.sc_acquire_catalog_slot(p_source text,p_token uuid)
returns text language plpgsql security invoker set search_path=pg_catalog,public as $$
declare r public.sc_catalog_limits%rowtype; t timestamptz; live jsonb; recent jsonb; today date;
begin
 if p_token is null or p_source is null then return 'unavailable'; end if;
 select * into r from public.sc_catalog_limits where source=p_source for update;
 if not found then return 'unavailable'; end if;
 t:=clock_timestamp(); today:=(t at time zone 'UTC')::date;
 select coalesce(jsonb_object_agg(key,value),'{}'::jsonb) into live from jsonb_each(r.leases)
 where (value #>> '{}')::timestamptz>t;
 select coalesce(jsonb_agg(value),'[]'::jsonb) into recent from jsonb_array_elements(r.starts) where (value #>> '{}')::timestamptz>t-make_interval(secs=>r.window_ms/1000.0);
 if r.budget_day<>today then r.admitted_today:=0;r.denied_today:=0; end if;
 if live ? p_token::text then return 'unavailable'; end if;
 if jsonb_array_length(recent)>=r.max_starts or t<r.cooldown_until or r.admitted_today>=r.daily_budget or
 (select count(*) from jsonb_object_keys(live))>=r.max_inflight then
  update public.sc_catalog_limits set leases=live,starts=recent,budget_day=today,admitted_today=r.admitted_today,denied_today=r.denied_today+1 where source=p_source;
  return 'limited';
 end if;
 update public.sc_catalog_limits set leases=live||jsonb_build_object(p_token::text,(t+interval '15 seconds')),
  budget_day=today,admitted_today=r.admitted_today+1,denied_today=r.denied_today,
  starts=recent||jsonb_build_array(t) where source=p_source;
 return 'granted';
end $$;
create function public.sc_release_catalog_slot(p_source text,p_token uuid,p_cooldown integer default 0)
returns boolean language plpgsql security invoker set search_path=pg_catalog,public as $$
begin
 if p_token is null or p_cooldown is null or p_cooldown not between 0 and 3600 then return false; end if;
 update public.sc_catalog_limits set leases=leases-p_token::text,
 cooldown_until=case when p_cooldown>0 then greatest(cooldown_until,clock_timestamp()+make_interval(secs=>p_cooldown)) else cooldown_until end
 where source=p_source and leases ? p_token::text;
 return found;
end $$;
-- Read-only public shape (service-role only): no tokens / leases / query data.
create function public.sc_read_catalog_limits()
returns table(source text,window_ms integer,max_starts integer,max_inflight integer,daily_budget integer,admitted_today integer,denied_today bigint,cooldown_seconds integer)
language sql stable security invoker set search_path=pg_catalog,public as $$
 select l.source,l.window_ms,l.max_starts,l.max_inflight,l.daily_budget,
 case when l.budget_day=(now() at time zone 'UTC')::date then l.admitted_today else 0 end,
 case when l.budget_day=(now() at time zone 'UTC')::date then l.denied_today else 0 end,
 case when l.cooldown_until>now() then least(3600,ceil(extract(epoch from (l.cooldown_until-now()))))::integer else 0 end
 from public.sc_catalog_limits l order by l.source;
$$;
revoke all on function public.sc_acquire_catalog_slot(text,uuid),public.sc_release_catalog_slot(text,uuid,integer),public.sc_read_catalog_limits() from public,anon,authenticated;
grant execute on function public.sc_acquire_catalog_slot(text,uuid),public.sc_release_catalog_slot(text,uuid,integer),public.sc_read_catalog_limits() to service_role;
commit;
