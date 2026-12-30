#!/usr/bin/env bash
# Disposable GitHub Actions service container only. Never read a DATABASE_URL.
set -euo pipefail
: "${SC_TEST_POSTGRES_CONTAINER:?Pass the disposable CI service container ID}"
[[ "$SC_TEST_POSTGRES_CONTAINER" =~ ^[0-9a-f]{12,64}$ ]] || { echo 'Invalid container ID'; exit 2; }
psql_fixture(){ docker exec -i "$SC_TEST_POSTGRES_CONTAINER" psql -X -U postgres -d sc_catalog_fixture -v ON_ERROR_STOP=1 "$@"; }
[[ "$(psql_fixture -Atc 'SELECT current_database()')" == sc_catalog_fixture ]] || exit 2
psql_fixture < tests/sql/stage2-fixture.sql
for file in supabase/migrations/20261229014225_add_verified_collection_moderators.sql supabase/migrations/20261229015630_add_personal_collection_reviews.sql supabase/migrations/20261229021559_release_session_revocation_and_review_author.sql docs/catalog-v2-schema-draft.sql docs/catalog-v2-controls-draft.sql docs/catalog-v2-dedupe-race-draft.sql docs/catalog-v2-health-draft.sql; do psql_fixture < "$file"; done
psql_fixture < tests/sql/stage2-assertions.sql
psql_fixture < tests/sql/catalog-health-assertions.sql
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
