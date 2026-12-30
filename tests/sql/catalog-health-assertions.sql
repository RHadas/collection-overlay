-- Only synthetic health records, no provider credentials or real search data.
DO $$ BEGIN
 IF has_table_privilege('anon','public.sc_catalog_health','SELECT') OR has_table_privilege('authenticated','public.sc_catalog_health','SELECT') OR has_function_privilege('authenticated','public.sc_record_catalog_health(jsonb)','EXECUTE') OR has_function_privilege('anon','public.sc_record_catalog_health(jsonb)','EXECUTE') THEN RAISE EXCEPTION 'HEALTH_ACL_FAILED'; END IF;
END $$;
SET ROLE service_role;
SELECT public.sc_record_catalog_health('[{"source":"rawg","attempts":2,"successes":1,"errors":0,"timeouts":0,"rate_limited":1,"not_ready":0,"cache_hits":39,"total_ms":200,"last_outcome":"rate_limited","last_at":"2025-01-02T00:00:00Z"}]'::jsonb);
SELECT public.sc_record_catalog_health('[{"source":"rawg","attempts":1,"successes":1,"errors":0,"timeouts":0,"rate_limited":0,"not_ready":0,"cache_hits":1,"total_ms":50,"last_outcome":"ok","last_at":"2025-01-01T00:00:00Z"}]'::jsonb);
SELECT public.sc_record_catalog_health('[{"source":"rawg","attempts":0,"successes":0,"errors":0,"timeouts":0,"rate_limited":0,"not_ready":0,"cache_hits":1,"total_ms":0,"last_outcome":null,"last_at":null}]'::jsonb);
DO $$ BEGIN
 IF NOT EXISTS(select from public.sc_catalog_health where source='rawg' and attempts=3 and successes=2 and rate_limited=1 and cache_hits=41 and total_ms=250 and last_outcome='rate_limited' and last_at='2025-01-02T00:00:00Z') THEN RAISE EXCEPTION 'HEALTH_ACCUMULATION_FAILED'; END IF;
 BEGIN
  PERFORM public.sc_record_catalog_health('[{"source":"arbitrary","attempts":0,"successes":0,"errors":0,"timeouts":0,"rate_limited":0,"not_ready":0,"cache_hits":0,"total_ms":0}]'::jsonb);
  RAISE EXCEPTION 'invalid record accepted';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'INVALID_HEALTH_RECORD' THEN RAISE; END IF; END;
END $$;
RESET ROLE;
-- Transaction rollback removes telemetry changes without touching collection identities.
BEGIN;
DELETE FROM public.sc_catalog_health;
ROLLBACK;
DO $$ BEGIN IF (SELECT count(*) FROM public.sc_catalog_health)<>1 THEN RAISE EXCEPTION 'HEALTH_ROLLBACK_FAILED'; END IF; END $$;
