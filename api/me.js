const { listModeratorChannels } = require("../lib/moderator-access");
const { send, getSession, activeSession, getSupabase, checkRateLimit } = require("../lib/server");
module.exports = async function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, { error: "METHOD_NOT_ALLOWED" });
  const session = getSession(req);
  if (!session) return send(res, 200, { authenticated: false });
  try {
    const supabase = getSupabase();
    if (!(await checkRateLimit(req, res, supabase, "session_probe", 120, 60, session.sub))) return;
    if(!await activeSession(req,supabase))return send(res,200,{authenticated:false});
    const { data, error } = await supabase.from("streamers")
      .select("twitch_user_id,twitch_login,display_name,access_status,account_role")
      .eq("twitch_user_id", session.sub)
      .maybeSingle();
    if (error) return send(res, 500, { error: "DATABASE_ERROR" });
    let moderator_channels=[],moderator_error=null;
    try{moderator_channels=await listModeratorChannels(supabase,session.sub)}
    catch(error){moderator_error=error.message==="MODERATOR_LOGIN_REQUIRED"?error.message:"MODERATOR_VERIFICATION_UNAVAILABLE"}
    return send(res, 200, { authenticated: true, user: {sub:session.sub,login:session.login,name:session.name,mode:session.mode,exp:session.exp}, streamer: data,moderator_channels,moderator_error });
  } catch (error) {
    console.error("Me API:", error.message);
    return send(res, 500, { error: "SERVER_CONFIG_ERROR" });
  }
};