const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("local Supabase migration files match the applied database versions", () => {
  const dir = path.join(__dirname, "..", "supabase", "migrations");
  const versions = fs.readdirSync(dir).filter(name => name.endsWith(".sql")).sort();
  assert.deepEqual(versions, [
    "20261225112410_add_revoked_access_status.sql",
    "20261225150655_add_api_rate_limits.sql",
    "20261225150705_add_service_role_only_policies.sql",
    "20261225151257_persist_api_rate_limit_counters.sql",
    "20261225155421_enforce_collection_identity.sql",
    "20261225155549_drop_redundant_collection_identity_indexes.sql"
  ]);
});
