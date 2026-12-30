-- Only disposable synthetic schema. Tests include shared circuit-breaker and
-- expiry recovery; production budgets are not activated by this fixture.
do $$ begin
 if has_table_privilege('anon','public.sc_catalog_limits','SELECT') or has_table_privilege('authenticated','public.sc_catalog_limits','UPDATE')
 or has_function_privilege('anon','public.sc_acquire_catalog_slot(text,uuid)','EXECUTE')
 or has_function_privilege('authenticated','public.sc_release_catalog_slot(text,uuid,integer)','EXECUTE')
 or has_function_privilege('authenticated','public.sc_read_catalog_limits()','EXECUTE') then raise exception 'LIMITS_ACL_FAILED'; end if;
end $$;
set role service_role;
do $$
declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
begin
 if public.sc_acquire_catalog_slot('unknown',a)<>'unavailable' then raise exception 'UNKNOWN_SOURCE'; end if;
 if public.sc_acquire_catalog_slot('rawg',a)<>'granted' then raise exception 'FIRST_SLOT'; end if;
 if public.sc_acquire_catalog_slot('rawg',a)<>'unavailable' then raise exception 'DUPLICATE_TOKEN'; end if;
 if public.sc_acquire_catalog_slot('rawg',b)<>'limited' then raise exception 'RATE_WINDOW'; end if;
 if public.sc_release_catalog_slot('rawg',b,3600) then raise exception 'FORGED_LEASE'; end if;
 if not public.sc_release_catalog_slot('rawg',a,60) then raise exception 'RELEASE_FAILED'; end if;
 if public.sc_acquire_catalog_slot('rawg',b)<>'limited' then raise exception 'COOLDOWN_FAILED'; end if;
 if not exists(select from public.sc_read_catalog_limits() where source='rawg' and admitted_today=1 and denied_today=2 and cooldown_seconds>0) then raise exception 'METRICS_WRONG'; end if;
end $$;
-- Reset only fixtures to exercise expired worker recovery and daily cap.
update public.sc_catalog_limits set starts='[]',leases=jsonb_build_object(gen_random_uuid()::text,now()-interval '5 seconds'),admitted_today=0,denied_today=0,budget_day=(now() at time zone 'UTC')::date-1, daily_budget=1 where source='omdb';
do $$ declare a uuid:=gen_random_uuid(); begin
 if public.sc_acquire_catalog_slot('omdb',a)<>'granted' then raise exception 'EXPIRED_LEASE_OR_DAY_RESET'; end if;
 if not public.sc_release_catalog_slot('omdb',a,0) then raise exception 'RELEASE_FAILED'; end if;
 update public.sc_catalog_limits set starts='[]' where source='omdb';
 if public.sc_acquire_catalog_slot('omdb',gen_random_uuid())<>'limited' then raise exception 'DAILY_BUDGET_FAILED'; end if;
end $$;
-- Concurrency bound independently of rate window.
update public.sc_catalog_limits set max_inflight=1,starts='[]',leases='{}',admitted_today=0 where source='wikidata';
do $$ declare a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); begin
 if public.sc_acquire_catalog_slot('wikidata',a)<>'granted' or public.sc_acquire_catalog_slot('wikidata',b)<>'limited' then raise exception 'INFLIGHT_CAP_FAILED'; end if;
 if not public.sc_release_catalog_slot('wikidata',a,0) then raise exception 'RELEASE_FAILED'; end if;
 if public.sc_acquire_catalog_slot('wikidata',b)<>'granted' then raise exception 'RELEASE_DID_NOT_FREE_SLOT'; end if;
 if not public.sc_release_catalog_slot('wikidata',b,0) then raise exception 'RELEASE_FAILED'; end if;
end $$;
-- Long window makes independent-process concurrency result deterministic.
update public.sc_catalog_limits set window_ms=60000,max_starts=4,max_inflight=4,daily_budget=100,starts='[]',leases='{}',admitted_today=0,denied_today=0 where source='tmdb';
reset role;
select 'PASS: provider limit ACL, invalid token, rolling window, 429 cooldown, expiry, daily reset, concurrency and metrics';
