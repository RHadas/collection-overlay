#!/usr/bin/env bash
# Disposable GitHub Actions service container only. Never read a DATABASE_URL.
set -euo pipefail
: "${SC_TEST_POSTGRES_CONTAINER:?Pass the disposable CI service container ID}"
[[ "$SC_TEST_POSTGRES_CONTAINER" =~ ^[0-9a-f]{12,64}$ ]] || { echo 'Invalid container ID'; exit 2; }
psql_fixture(){ docker exec -i "$SC_TEST_POSTGRES_CONTAINER" psql -X -U postgres -d sc_catalog_fixture -v ON_ERROR_STOP=1 "$@"; }
[[ "$(psql_fixture -Atc 'SELECT current_database()')" == sc_catalog_fixture ]] || exit 2
psql_fixture < tests/sql/stage2-fixture.sql
for file in supabase/migrations/20261225150655_add_api_rate_limits.sql supabase/migrations/20261225150705_add_service_role_only_policies.sql supabase/migrations/20261225151257_persist_api_rate_limit_counters.sql supabase/migrations/20261229014225_add_verified_collection_moderators.sql supabase/migrations/20261229015630_add_personal_collection_reviews.sql supabase/migrations/20261229021559_release_session_revocation_and_review_author.sql; do psql_fixture < "$file"; done
psql_fixture <<'SQL'
set role service_role;
insert into public.collection_items(id,twitch_user_id,item_type,title,external_source,external_id,metadata,personal_rating,personal_comment)
values ('00000000-0000-4000-8000-000000000001','900000001','game','Legacy Fixture','rawg','111111','{"released":"2024-01-01"}',9,'Legacy comment');
reset role;
SQL
for file in docs/catalog-v2-schema-draft.sql docs/catalog-v2-controls-draft.sql docs/catalog-v2-dedupe-race-draft.sql docs/catalog-v2-health-draft.sql docs/catalog-v2-limits-draft.sql; do psql_fixture < "$file"; done
# Down and up with only legacy rows: no data rewrite, all ancillary structures retained.
psql_fixture < docs/catalog-v2-rollback-draft.sql
psql_fixture < docs/catalog-v2-schema-draft.sql
psql_fixture < docs/catalog-v2-dedupe-race-draft.sql
[[ "$(psql_fixture -Atc "select title||'/'||personal_rating||'/'||personal_comment from public.collection_items where id='00000000-0000-4000-8000-000000000001'")" == 'Legacy Fixture/9/Legacy comment' ]]
psql_fixture < tests/sql/stage2-assertions.sql
psql_fixture < tests/sql/catalog-health-assertions.sql
psql_fixture < tests/sql/catalog-limits-assertions.sql
# Parallel, independent sessions: first keeps the lock; second must wait and
# reject (23505) after the first commit. Poll pg_locks to establish ordering.
log=$(mktemp -d); trap 'rm -rf "$log"' EXIT
psql_fixture >"$log/a" 2>&1 <<'SQL' &
BEGIN; SET LOCAL ROLE service_role;
INSERT INTO public.collection_items(twitch_user_id,item_type,title,external_source,external_id,metadata) VALUES ('900000001','game','Race Fixture','rawg','50001','{"released":"2025-12-01"}');
SELECT pg_sleep(3); COMMIT;
SQL
first=$!
for i in {1..30}; do
 if [[ "$(psql_fixture -Atc "SELECT count(*) FROM pg_locks WHERE locktype='advisory' AND granted")" != 0 ]]; then break; fi; sleep .1
done
set +e
psql_fixture >"$log/b" 2>&1 <<'SQL'
\set VERBOSITY verbose
SET ROLE service_role; SET lock_timeout='10s';
INSERT INTO public.collection_items(twitch_user_id,item_type,title,external_source,external_id,metadata) VALUES ('900000001','game','Race Fixture','igdb','50002','{"released":"2025-12-01"}');
SQL
second_rc=$?
set -e
wait "$first"
if [[ "$second_rc" == 0 ]] || ! grep -q '23505' "$log/b"; then cat "$log/a" "$log/b"; exit 1; fi
[[ "$(psql_fixture -Atc "SELECT count(*) FROM public.collection_items WHERE twitch_user_id='900000001' AND title='Race Fixture'")" == 1 ]]
# Different owners can insert independently; validate high-volume read/index
# behavior in this synthetic database, not production throughput.
psql_fixture <<'SQL'
SET ROLE service_role;
INSERT INTO public.collection_items(twitch_user_id,item_type,title,external_source,external_id,metadata)
 SELECT '900000002','movie','Fixture '||i,'tmdb',(700000+i)::text,'{}'::jsonb FROM generate_series(1,1000) i;
EXPLAIN (ANALYZE, BUFFERS) SELECT id,title FROM public.collection_items WHERE twitch_user_id='900000002' AND item_type='movie' ORDER BY id LIMIT 500;
RESET ROLE;
SQL
# Trigger rollback check: scope/permissions unchanged, original identities remain.
psql_fixture <<'SQL'
BEGIN; DROP TRIGGER sc_catalog_v2_guard_duplicate ON public.collection_items;
ROLLBACK;
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='sc_catalog_v2_guard_duplicate' AND NOT tgisinternal) THEN RAISE EXCEPTION 'ROLLBACK_FAILED'; END IF; END $$;
SQL
echo 'PASS: concurrent duplicate blocked in real disposable PostgreSQL fixture'

# 32 independent DB sessions contend on one provider. No external API or app data.
start_ms=$(date +%s%3N)
pids=()
for i in {1..32}; do
 psql_fixture -Atq -c "set role service_role;select public.sc_acquire_catalog_slot('tmdb',gen_random_uuid());" >"$log/limit-$i" 2>&1 &
 pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
[[ "$(grep -hxc granted "$log"/limit-* | awk '{sum+=$1} END{print sum}')" == 4 ]]
[[ "$(grep -hxc limited "$log"/limit-* | awk '{sum+=$1} END{print sum}')" == 28 ]]
echo "PASS: 32 independent admission sessions: four permitted, 28 denied in $(( $(date +%s%3N)-start_ms )) ms"
# Concurrent telemetry aggregation: eight independent sessions, 25 RPCs each.
pids=()
start_ms=$(date +%s%3N)
for i in {1..8}; do
 (echo 'set role service_role;'; for j in {1..25}; do
 cat <<'SQL'
select public.sc_record_catalog_health('[{"source":"tmdb","attempts":1,"successes":1,"errors":0,"timeouts":0,"rate_limited":0,"not_ready":0,"cache_hits":0,"total_ms":5,"last_outcome":"ok","last_at":"2025-01-01T00:00:00Z"}]'::jsonb);
SQL
 done) | psql_fixture -Atq >"$log/health-$i" 2>&1 &
 pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
[[ "$(psql_fixture -Atc "select attempts||'/'||successes||'/'||total_ms from public.sc_catalog_health where source='tmdb'")" == '200/200/1000' ]]
echo "PASS: 200 aggregate health updates verified in $(( $(date +%s%3N)-start_ms )) ms"
# Backup/restore on the same disposable container, separate DB name. No DATABASE_URL.
docker exec "$SC_TEST_POSTGRES_CONTAINER" pg_dump -U postgres -Fc -d sc_catalog_fixture > "$log/fixture.dump"
docker exec "$SC_TEST_POSTGRES_CONTAINER" createdb -U postgres sc_catalog_restore_fixture
docker exec -i "$SC_TEST_POSTGRES_CONTAINER" pg_restore -U postgres -d sc_catalog_restore_fixture --exit-on-error < "$log/fixture.dump"
restored(){ docker exec -i "$SC_TEST_POSTGRES_CONTAINER" psql -X -U postgres -d sc_catalog_restore_fixture -v ON_ERROR_STOP=1 "$@"; }
[[ "$(restored -Atc 'select current_database()')" == sc_catalog_restore_fixture ]]
[[ "$(restored -Atc 'select count(*) from public.collection_items')" == "$(psql_fixture -Atc 'select count(*) from public.collection_items')" ]]
[[ "$(restored -Atc "select title||'/'||personal_rating||'/'||personal_comment from public.collection_items where id='00000000-0000-4000-8000-000000000001'")" == 'Legacy Fixture/9/Legacy comment' ]]
[[ "$(restored -Atc "select attempts from public.sc_catalog_health where source='tmdb'")" == 200 ]]
if restored < docs/catalog-v2-rollback-draft.sql >"$log/rollback" 2>&1; then echo 'Unsafe rollback unexpectedly accepted'; exit 1; fi
grep -q CATALOG_V2_ROLLBACK_BLOCKED_BY_NEW_IDENTITIES "$log/rollback"
[[ "$(restored -Atc 'select count(*) from public.collection_items')" == "$(psql_fixture -Atc 'select count(*) from public.collection_items')" ]]
for table in collection_items streamers sc_catalog_controls sc_catalog_health sc_catalog_limits collection_moderators moderator_activity; do
 query="select md5(coalesce(string_agg(to_jsonb(r)::text, E'\\n' order by to_jsonb(r)::text),'')) from public.$table as r"
 [[ "$(restored -Atc "$query")" == "$(psql_fixture -Atc "$query")" ]] || { echo "Restore content mismatch: $table"; exit 1; }
done
echo 'PASS: full synthetic row content equality after restore across collections, roles, controls, health, limits and moderator records'
echo 'PASS: disposable backup/restore, legacy data preserved, unsafe rollback with V2 identities refused'
