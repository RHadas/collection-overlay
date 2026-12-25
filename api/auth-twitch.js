const crypto = require("crypto");
const { send } = require("../lib/server");
module.exports = async function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, { error: "METHOD_NOT_ALLOWED" });
  const required = ["TWITCH_CLIENT_ID", "TWITCH_CLIENT_SECRET", "TWITCH_REDIRECT_URI", "SESSION_SECRET"];
  const missing = required.filter(k => !process.env[k]);
  if (missing.length || (process.env.SESSION_SECRET || "").length < 32) return send(res, 500, { error: "SERVER_CONFIG_MISSING_OR_WEAK", missing, session_secret_min_length: 32 });
  const state = crypto.randomBytes(24).toString("hex");
  res.setHeader("Set-Cookie", "sc_oauth_state=" + state + "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600");
  const url = new URL("https://id.twitch.tv/oauth2/authorize");
  url.searchParams.set("client_id", process.env.TWITCH_CLIENT_ID);
  url.searchParams.set("redirect_uri", process.env.TWITCH_REDIRECT_URI);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", "user:read:email");
  url.searchParams.set("state", state);
  res.statusCode = 302; res.setHeader("Location", url.toString()); res.end();
};