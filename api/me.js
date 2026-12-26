const { send, getSession, getSupabase, checkRateLimit } = require("../lib/server");
module.exports = async function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, { error: "METHOD_NOT_ALLOWED" });
  const session = getSession(req);
  if (!session) return send(res, 200, { authenticated: false });
  try {
    const supabase = getSupabase();
    if (!(await checkRateLimit(req, res, supabase, "session_probe", 120, 60, session.sub))) return;
    const { data, error } = await supabase.from("streamers")
      .select("twitch_user_id,twitch_login,display_name,access_status,account_role")
      .eq("twitch_user_id", session.sub)
      .maybeSingle();
    if (error) return send(res, 500, { error: "DATABASE_ERROR" });
    return send(res, 200, { authenticated: true, user: session, streamer: data });
  } catch (error) {
    console.error("Me API:", error.message);
    return send(res, 500, { error: "SERVER_CONFIG_ERROR" });
  }
};