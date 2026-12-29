const crypto = require("crypto");
const { MODERATOR_SCOPE } = require("../lib/twitch-moderators");
const { getSupabase, send, checkRateLimit } = require("../lib/server");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, { error: "METHOD_NOT_ALLOWED" });

  const mode = req.query?.mode === "moderator" ? "moderator" : "streamer";
  const required = ["TWITCH_CLIENT_ID", "TWITCH_CLIENT_SECRET", "TWITCH_REDIRECT_URI", "SESSION_SECRET"];
  const missing = required.filter(k => !process.env[k]?.trim());
  if (missing.length || (process.env.SESSION_SECRET || "").length < 32) {
    return res.redirect("/creator.html?auth_error=server_config_missing");
  }

  let callbackUrl;
  try {
    callbackUrl = new URL(process.env.TWITCH_REDIRECT_URI);
    if (callbackUrl.protocol !== "https:" || callbackUrl.pathname !== "/api/auth-callback" || callbackUrl.search || callbackUrl.hash || callbackUrl.username || callbackUrl.password) {
      return send(res, 500, { error: "TWITCH_REDIRECT_URI_INVALID" });
    }
  } catch (_) {
    return send(res, 500, { error: "TWITCH_REDIRECT_URI_INVALID" });
  }

  // Vercel creates a different URL for each deployment. Always begin OAuth
  // on the exact host registered as the callback so the state cookie is
  // written and read on the same host.
  const requestHost = String(req.headers.host || "").split(":")[0].toLowerCase();
  if (requestHost && requestHost !== callbackUrl.host.toLowerCase()) {
    res.setHeader("Cache-Control", "no-store");
    res.statusCode = 302;
    res.setHeader("Location", callbackUrl.origin + "/api/auth-twitch" + (mode==="moderator"?"?mode=moderator":""));
    return res.end();
  }

  const supabase = getSupabase();
  if (!(await checkRateLimit(req, res, supabase, "oauth_start", 10, 600))) return;

  const state = crypto.randomBytes(24).toString("hex");
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Set-Cookie", ["__Host-sc_oauth_state=" + state + "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600", "__Host-sc_oauth_mode="+mode+"; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600"]);

  const url = new URL("https://id.twitch.tv/oauth2/authorize");
  url.searchParams.set("client_id", process.env.TWITCH_CLIENT_ID);
  url.searchParams.set("redirect_uri", callbackUrl.toString());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("state", state);
  if(mode==="moderator")url.searchParams.set("scope",MODERATOR_SCOPE);

  res.statusCode = 302;
  res.setHeader("Location", url.toString());
  return res.end();
};
