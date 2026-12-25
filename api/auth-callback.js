const { supabase, send, cookie, setSession } = require("../lib/server");
module.exports = async function handler(req, res) {
  if (req.method !== "GET") return send(res, 405, { error: "METHOD_NOT_ALLOWED" });
  if (!process.env.TWITCH_CLIENT_SECRET || !process.env.SESSION_SECRET) return res.redirect("/streamers.html?auth_error=server_config_missing");
  const code = req.query.code, state = req.query.state;
  const expected = cookie(req, "sc_oauth_state");
  res.setHeader("Set-Cookie", "sc_oauth_state=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0");
  if (req.query.error) return res.redirect("/streamers.html?auth_error=" + encodeURIComponent(req.query.error));
  if (!code || !state || !expected || state !== expected) return res.redirect("/streamers.html?auth_error=invalid_state");
  try {
    const tokenResponse = await fetch("https://id.twitch.tv/oauth2/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: process.env.TWITCH_CLIENT_ID,
        client_secret: process.env.TWITCH_CLIENT_SECRET,
        code, grant_type: "authorization_code",
        redirect_uri: process.env.TWITCH_REDIRECT_URI
      })
    });
    const token = await tokenResponse.json();
    if (!tokenResponse.ok || !token.access_token) throw new Error("TWITCH_TOKEN_EXCHANGE_FAILED");
    const verify = await fetch("https://api.twitch.tv/helix/users", {
      headers: { "Client-Id": process.env.TWITCH_CLIENT_ID, "Authorization": "Bearer " + token.access_token }
    });
    const profile = await verify.json();
    const u = profile.data && profile.data[0];
    if (!verify.ok || !u || !u.id) throw new Error("TWITCH_PROFILE_FAILED");
    const { data: existing, error: lookupError } = await supabase.from("streamers")
      .select("twitch_user_id,access_status,account_role").eq("twitch_user_id", u.id).maybeSingle();
    if (lookupError) throw lookupError;
    if (!existing) {
      const { error } = await supabase.from("streamers").insert({
        twitch_user_id: u.id, twitch_login: u.login, display_name: u.display_name,
        access_status: "pending", account_role: "streamer"
      });
      if (error) throw error;
    } else {
      const { error } = await supabase.from("streamers").update({
        twitch_login: u.login, display_name: u.display_name, updated_at: new Date().toISOString()
      }).eq("twitch_user_id", u.id);
      if (error) throw error;
    }
    const { data: pending } = await supabase.from("connection_applications").select("id")
      .eq("twitch_user_id", u.id).eq("status", "pending").maybeSingle();
    if (!pending && (!existing || existing.access_status !== "approved")) {
      const { error } = await supabase.from("connection_applications").insert({
        twitch_user_id: u.id, twitch_login: u.login, display_name: u.display_name, status: "pending"
      });
      if (error && error.code !== "23505") throw error;
      if (existing && ["rejected", "revoked"].includes(existing.access_status)) {
        const { error: resetError } = await supabase.from("streamers").update({ access_status: "pending", updated_at: new Date().toISOString() }).eq("twitch_user_id", u.id);
        if (resetError) throw resetError;
      }
    }
    if (existing && existing.access_status === "approved") {
      setSession(res, u); return res.redirect("/streamers.html");
    }
    setSession(res, u);
    return res.redirect("/streamers.html?status=" + encodeURIComponent(existing ? existing.access_status : "pending"));
  } catch (e) {
    console.error("Twitch callback:", e.message);
    return res.redirect("/streamers.html?auth_error=callback_failed");
  }
};