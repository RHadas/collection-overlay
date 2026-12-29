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
    "20261225155549_drop_redundant_collection_identity_indexes.sql",
    "20261229014225_add_verified_collection_moderators.sql",
    "20261229015630_add_personal_collection_reviews.sql",
    "20261229021559_release_session_revocation_and_review_author.sql"
  ]);
});

test("moderator mutation and audit are service-role only with transactional grant and channel locks",()=>{
 const sql=fs.readFileSync(path.join(__dirname,"..","supabase","migrations","20261229014225_add_verified_collection_moderators.sql"),"utf8");
 for(const table of ["collection_moderators","moderator_activity"]){
  assert.match(sql,new RegExp("alter table public\\."+table+" enable row level security","i"));
  assert.match(sql,new RegExp("revoke all on public\\."+table+" from public, anon, authenticated","i"));
 }
 assert.match(sql,/security invoker set search_path = ''/i);
 assert.match(sql,/access_status='approved' for share/i);
 assert.match(sql,/moderator_id=p_moderator_id for share/i);
 assert.match(sql,/c\.twitch_user_id=p_channel_id and c\.id=p_item_id/i);
 assert.match(sql,/revoke all on function public\.moderator_collection_write.*from public, anon, authenticated/i);
 assert.match(sql,/insert into public\.moderator_activity/i);
});

test("personal reviews are separate bounded fields and guarded on moderator insert and update",()=>{
 const sql=fs.readFileSync(path.join(__dirname,"..","supabase","migrations","20261229015630_add_personal_collection_reviews.sql"),"utf8");
 assert.match(sql,/add column personal_rating smallint/i);
 assert.match(sql,/check \(personal_rating between 1 and 10\)/i);
 assert.match(sql,/check \(char_length\(personal_comment\) <= 1000\)/i);
 assert.match(sql,/security invoker set search_path = ''/i);
 assert.match(sql,/access_status='approved' for share/i);
 assert.match(sql,/moderator_id=p_moderator_id for share/i);
 assert.match(sql,/personal_rating=case when p_values \? 'personal_rating'/i);
 assert.match(sql,/personal_comment=case when p_values \? 'personal_comment'/i);
 assert.match(sql,/revoke all on function public\.moderator_collection_write.*from public, anon, authenticated/i);
 assert.doesNotMatch(sql,/update public\.collection_items.*set personal_rating.*metadata/i);
});

test("revocable session RPCs are invoker-only and not exposed to regular roles",()=>{
 const sql=fs.readFileSync(path.join(__dirname,"..","supabase","migrations","20261229021559_release_session_revocation_and_review_author.sql"),"utf8");
 assert.match(sql,/alter table private\.sc_sessions enable row level security/i);assert.match(sql,/revoke all on private\.sc_sessions from public, anon, authenticated/i);assert.match(sql,/revoke all on function public\.sc_session_open.*from public,anon,authenticated/i);
 assert.match(sql,/session_hash=p_session_hash and twitch_user_id=p_user_id and expires_at>now\(\)/i);assert.match(sql,/add column personal_comment_author text/i);
});
