const crypto = require("crypto");
const { MODERATOR_SCOPE } = require("../lib/twitch-moderators");
const { getSupabase, send, cookie, setSession, checkRateLimit } = require("../lib/server");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, { error: "METHOD_NOT_ALLOWED" });
  res.setHeader("Cache-Control", "no-store");

  if (!process.env.TWITCH_CLIENT_ID || !process.env.TWITCH_REDIRECT_URI || !process.env.TWITCH_CLIENT_SECRET || (process.env.SESSION_SECRET || "").length < 32) {
    return res.redirect("/creator.html?auth_error=server_config_missing");
  }

  let callbackUrl;
  try {
    callbackUrl = new URL(process.env.TWITCH_REDIRECT_URI);
    if (callbackUrl.protocol !== "https:" || callbackUrl.pathname !== "/api/auth-callback" || callbackUrl.search || callbackUrl.hash || callbackUrl.username || callbackUrl.password) {
      return res.redirect("/creator.html?auth_error=redirect_config_invalid");
    }
  } catch (_) {
    return res.redirect("/creator.html?auth_error=redirect_config_invalid");
  }

  // If a deployment-specific Vercel URL receives the callback, forward the
  // OAuth response to the canonical branch domain where the state cookie lives.
  const requestHost = String(req.headers.host || "").split(":")[0].toLowerCase();
  if (requestHost && requestHost !== callbackUrl.host.toLowerCase()) {
    const incoming = new URL(req.url || callbackUrl.pathname, callbackUrl.origin);
    const target = new URL(callbackUrl.pathname, callbackUrl.origin);
    target.search = incoming.search;
    res.statusCode = 302;
    res.setHeader("Location", target.toString());
    return res.end();
  }

  const code = typeof req.query.code === "string" ? req.query.code : "";
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const expected = cookie(req, "__Host-sc_oauth_state");
  const mode = cookie(req,"__Host-sc_oauth_mode");
  res.setHeader("Set-Cookie", ["__Host-sc_oauth_state=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0","__Host-sc_oauth_mode=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"]);

  if (req.query.error) return res.redirect("/creator.html?auth_error=" + encodeURIComponent(String(req.query.error)));
  const validFormat = /^[a-f0-9]{48}$/i.test(state) && /^[a-f0-9]{48}$/i.test(expected);
  const stateMatches = validFormat && crypto.timingSafeEqual(Buffer.from(state, "hex"), Buffer.from(expected, "hex"));
  if (!code || !stateMatches) return res.redirect("/creator.html?auth_error=invalid_state");

  try {
    const supabase = getSupabase();
    if (!(await checkRateLimit(req, res, supabase, "oauth_callback", 10, 600))) return;
    const tokenResponse = await fetch("https://id.twitch.tv/oauth2/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.TWITCH_CLIENT_ID,
        client_secret: process.env.TWITCH_CLIENT_SECRET,
        code,
        grant_type: "authorization_code",
        redirect_uri: callbackUrl.toString()
      }),
      signal: AbortSignal.timeout(10000)
    });
    const token = await tokenResponse.json();
    if (!tokenResponse.ok || !token.access_token) throw new Error("TWITCH_TOKEN_EXCHANGE_FAILED");

    const verify = await fetch("https://api.twitch.tv/helix/users", {
      headers: {
        "Client-Id": process.env.TWITCH_CLIENT_ID,
        "Authorization": "Bearer " + token.access_token
      },
      signal: AbortSignal.timeout(10000)
    });
    const profile = await verify.json();
    const user = profile.data && profile.data[0];
    if (!verify.ok || !user || !user.id) throw new Error("TWITCH_PROFILE_FAILED");

    if(mode==="moderator"){
      if(!Array.isArray(token.scope)||!token.scope.includes(MODERATOR_SCOPE))return res.redirect("/creator.html?auth_error=moderator_scope_required");
      await setSession(res,user,"moderator",supabase);
      return res.redirect("/creator.html?mode=moderator");
    }

    const { data: existing, error: lookupError } = await supabase.from("streamers")
      .select("twitch_user_id,access_status,account_role")
      .eq("twitch_user_id", user.id)
      .maybeSingle();
    if (lookupError) throw lookupError;

    if (!existing) {
      const { error } = await supabase.from("streamers").insert({
        twitch_user_id: user.id,
        twitch_login: user.login,
        display_name: user.display_name,
        access_status: "pending",
        account_role: "streamer"
      });
      if (error) throw error;
    } else {
      const { error } = await supabase.from("streamers").update({
        twitch_login: user.login,
        display_name: user.display_name,
        updated_at: new Date().toISOString()
      }).eq("twitch_user_id", user.id);
      if (error) throw error;
    }

    const { data: pending, error: pendingError } = await supabase.from("connection_applications")
      .select("id")
      .eq("twitch_user_id", user.id)
      .eq("status", "pending")
      .maybeSingle();
    if (pendingError) throw pendingError;

    if (!pending && (!existing || ["pending", "rejected", "revoked"].includes(existing.access_status))) {
      const { error } = await supabase.from("connection_applications").insert({
        twitch_user_id: user.id,
        twitch_login: user.login,
        display_name: user.display_name,
        status: "pending"
      });
      if (error && error.code !== "23505") throw error;

      if (existing && ["rejected", "revoked"].includes(existing.access_status)) {
        const { error: resetError } = await supabase.from("streamers").update({
          access_status: "pending",
          updated_at: new Date().toISOString()
        }).eq("twitch_user_id", user.id);
        if (resetError) throw resetError;
      }
    }

    await setSession(res, user, "streamer", supabase);
    if (existing && existing.access_status === "approved") return res.redirect("/creator.html");
    return res.redirect("/creator.html?status=" + encodeURIComponent(existing ? existing.access_status : "pending"));
  } catch (error) {
    console.error("Twitch callback:", error.message);
    return res.redirect("/creator.html?auth_error=callback_failed");
  }
};
