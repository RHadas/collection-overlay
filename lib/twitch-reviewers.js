const { resolveModeratorLogin } = require("./twitch-moderators");

// Official Twitch Extension Review channels (Twitch developer documentation).
// No caller-provided names, IDs, roles or statuses are accepted.
const REVIEW_LOGINS = Object.freeze(["qa_moderation", "qa_moderation3"]);

async function provisionReviewers(supabase, ownerId, resolve = resolveModeratorLogin) {
  // Resolve both accounts via authenticated Helix before touching the database.
  const verified = await Promise.all(REVIEW_LOGINS.map(login => resolve(login)));
  if (verified.some((u, i) => !u || typeof u.id !== "string" ||
      !/^\d{1,32}$/.test(u.id) || u.id === String(ownerId) ||
      u.login !== REVIEW_LOGINS[i]) || new Set(verified.map(u => u.id)).size !== REVIEW_LOGINS.length) {
    throw new Error("TWITCH_REVIEW_IDENTITY_MISMATCH");
  }
  const rows = verified.map((u, i) => ({
    twitch_user_id: u.id,
    twitch_login: REVIEW_LOGINS[i],
    display_name: typeof u.display_name === "string" && u.display_name ? u.display_name : REVIEW_LOGINS[i],
    account_role: "streamer",
    access_status: "approved"
  }));
  // Insert only: re-running the tool cannot restore a revoked, suspended or
  // rejected account, overwrite existing privileges, or change another account.
  const {error} = await supabase.from("streamers").upsert(rows, {
    onConflict: "twitch_user_id", ignoreDuplicates: true
  });
  if (error) throw new Error("DATABASE_ERROR");
  const {data, error: readError} = await supabase.from("streamers")
    .select("twitch_user_id,twitch_login,access_status,account_role")
    .in("twitch_user_id", rows.map(r => r.twitch_user_id));
  if (readError || !Array.isArray(data) || data.length !== rows.length) throw new Error("DATABASE_ERROR");
  return rows.map(row => {
    const actual = data.find(x => x.twitch_user_id === row.twitch_user_id);
    if (!actual) throw new Error("DATABASE_ERROR");
    return {twitch_user_id: row.twitch_user_id, twitch_login: row.twitch_login,
      access_status: actual.access_status, account_role: actual.account_role};
  });
}
module.exports = { provisionReviewers, REVIEW_LOGINS };
