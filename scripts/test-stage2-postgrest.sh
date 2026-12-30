#!/usr/bin/env bash
# Run only after the disposable PostgreSQL fixture; no external DB URL or secrets.
set -euo pipefail
: "${SC_TEST_POSTGRES_CONTAINER:?Pass disposable CI service container ID}"
[[ "$SC_TEST_POSTGRES_CONTAINER" =~ ^[0-9a-f]{12,64}$ ]] || exit 2
db(){ docker exec -i "$SC_TEST_POSTGRES_CONTAINER" psql -X -U postgres -d sc_catalog_fixture -v ON_ERROR_STOP=1 "$@"; }
[[ "$(db -Atc 'select current_database()')" == sc_catalog_fixture ]] || exit 2
db <<'SQL'
CREATE ROLE sc_fixture_authenticator LOGIN NOINHERIT PASSWORD 'fixture-only-postgrest-password';
GRANT anon, authenticated, service_role TO sc_fixture_authenticator;
SQL
network=$(docker inspect -f '{{range $k,$v := .NetworkSettings.Networks}}{{println $k}}{{end}}' "$SC_TEST_POSTGRES_CONTAINER")
ip=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{println .IPAddress}}{{end}}' "$SC_TEST_POSTGRES_CONTAINER")
[[ "$network" =~ ^[a-zA-Z0-9_.-]+$ && "$ip" =~ ^[0-9.]+$ ]] || exit 2
container=$(docker run --detach --rm --network "$network" --publish 127.0.0.1::3000 \
  -e "PGRST_DB_URI=postgres://sc_fixture_authenticator:fixture-only-postgrest-password@$ip:5432/sc_catalog_fixture" \
  -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e PGRST_DB_MAX_ROWS=250 \
  -e PGRST_JWT_SECRET=fixture-only-stage2-postgrest-jwt-not-a-secret \
  postgrest/postgrest:v12.2.12)
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT
addr=$(docker port "$container" 3000/tcp)
[[ "$addr" =~ ^127\.0\.0\.1:[0-9]+$ ]] || exit 2
SC_TEST_POSTGREST_PORT="${addr##*:}" node scripts/test-stage2-postgrest.cjs
SC_TEST_POSTGREST_PORT="${addr##*:}" node scripts/test-stage2-http.cjs
