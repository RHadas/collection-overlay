const { createClient } = require("@supabase/supabase-js");
const crypto = require("crypto");

const OWNER_ID = process.env.OWNER_TWITCH_ID || "461390249";
const COOKIE = "__Host-sc_session";
const LEGACY_COOKIE = "sc_session";
const SESSION_SECONDS = 7 * 24 * 60 * 60;

let cachedDb=null,cachedUrl=null,cachedKey=null;
function getSupabase() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_SERVER_CONFIG_MISSING");
  if(cachedDb&&cachedUrl===url&&cachedKey===key)return cachedDb;
  cachedUrl=url;cachedKey=key;
  cachedDb=createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  return cachedDb;
}

function send(res, status, body) {
  res.status(status).setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  return res.end(JSON.stringify(body));
}
function cookie(req, name) {
  const raw = req.headers.cookie || "";
  const part = raw.split(";").map(x => x.trim()).find(x => x.startsWith(name + "="));
  if (!part) return "";
  try { return decodeURIComponent(part.slice(name.length + 1)); } catch (_) { return ""; }
}
function sign(value) {
  return crypto.createHmac("sha256", process.env.SESSION_SECRET).update(value).digest("base64url");
}
async function setSession(res, user, mode, db = getSupabase()) {
  const sid = crypto.randomBytes(32).toString("base64url");
  const exp = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const { error } = await db.rpc("sc_session_open", { p_session_hash: sessionHash(sid), p_user_id: user.id, p_exp: new Date(exp * 1000).toISOString() });
  if (error) throw new Error("SESSION_CREATE_FAILED");
  const payload = Buffer.from(JSON.stringify({
    sub: user.id, login: user.login, name: user.display_name, sid,
    ...(mode==="moderator"?{mode:"moderator"}:{}),
    exp
  })).toString("base64url");
  const token = payload + "." + sign(payload);
  const sessionCookie = COOKIE + "=" + encodeURIComponent(token) + "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" + SESSION_SECONDS;
  const currentCookies = res.getHeader("Set-Cookie");
  res.setHeader("Set-Cookie", currentCookies ? (Array.isArray(currentCookies) ? currentCookies.concat(sessionCookie) : [currentCookies, sessionCookie]) : sessionCookie);
}
function clearSession(res) {
  res.setHeader("Set-Cookie", [COOKIE, LEGACY_COOKIE].map(name => name + "=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"));
}
function getSession(req) {
  const token = cookie(req, COOKIE);
  const parts = token.split(".");
  if (parts.length !== 2 || (process.env.SESSION_SECRET || "").length < 32) return null;
  const expected = Buffer.from(sign(parts[0]));
  const actual = Buffer.from(parts[1]);
  if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) return null;
  try {
    const data = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    if (typeof data.sid !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(data.sid) || typeof data.sub !== "string" || !/^\d{1,32}$/.test(data.sub) || !Number.isSafeInteger(data.exp) || data.exp <= Math.floor(Date.now() / 1000)) return null;
    return data;
  } catch (_) { return null; }
}
function sessionHash(sid) { return crypto.createHash("sha256").update(sid).digest("hex"); }
async function activeSession(req, db) {
  const session = getSession(req);
  if (!session) return null;
  const {data,error} = await db.rpc("sc_session_active", {p_session_hash:sessionHash(session.sid),p_user_id:session.sub});
  if(error || typeof data !== "boolean") throw new Error("SESSION_CHECK_FAILED");
  return data ? session : null;
}
async function requireSession(req,res,db) {
  try { const session=await activeSession(req,db); if(session)return session; }
  catch (_) { send(res,503,{error:"SESSION_CHECK_UNAVAILABLE"});return null; }
  send(res,401,{error:"AUTH_REQUIRED"});return null;
}
async function revokeSession(req,db) {
  const session=getSession(req);
  if(!session)return;
  const {error}=await db.rpc("sc_session_revoke",{p_session_hash:sessionHash(session.sid),p_user_id:session.sub});
  if(error)throw new Error("SESSION_REVOKE_FAILED");
}
async function requireUser(req, res, db = getSupabase()) {
  const session = await requireSession(req,res,db);
  if (!session) return null;
  const { data, error } = await db.from("streamers").select("*").eq("twitch_user_id", session.sub).maybeSingle();
  if (error || !data) { send(res, 403, { error: "ACCOUNT_NOT_REGISTERED" }); return null; }
  if (data.access_status !== "approved") {
    send(res, 403, { error: "ACCESS_" + String(data.access_status).toUpperCase(), status: data.access_status });
    return null;
  }
  return { session, streamer: data };
}
async function requireOwner(req, res, db = getSupabase()) {
  const user = await requireUser(req, res, db);
  if (!user) return null;
  if (user.session.sub !== OWNER_ID || user.streamer.account_role !== "owner") {
    send(res, 403, { error: "OWNER_ONLY" }); return null;
  }
  return user;
}
function requireSameOrigin(req, res) {
  const origin = req.headers.origin;
  const host = String(req.headers.host || "").toLowerCase();
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "https").split(",")[0].trim().toLowerCase();
  let parsed;
  try { parsed = new URL(origin); } catch (_) { parsed = null; }
  if (!parsed || !host || parsed.host.toLowerCase() !== host || parsed.protocol !== forwardedProto + ":") {
    send(res, 403, { error: "ORIGIN_NOT_ALLOWED" });
    return false;
  }
  return true;
}
async function checkRateLimit(req, res, db, scope, limit, windowSeconds, subject = "") {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    send(res, 503, { error: "RATE_LIMIT_UNAVAILABLE" });
    return false;
  }
  const headers = req.headers || {};
  const forwarded = headers["x-vercel-forwarded-for"] || headers["x-forwarded-for"] || headers["x-real-ip"] || (req.socket && req.socket.remoteAddress) || "";
  const ip = String(forwarded).split(",")[0].trim().slice(0, 128) || "unknown";
  // Account quotas must not reset when a signed-in user changes IP. Anonymous quotas remain IP-scoped.
  const digest = crypto.createHmac("sha256", secret)
    .update([scope, subject ? "user:" + String(subject) : "ip:" + ip].join("|"))
    .digest("hex");
  try {
    const { data, error } = await db.rpc("consume_api_rate_limit", {
      p_bucket_key: String(scope).slice(0, 32) + ":" + digest,
      p_limit: limit,
      p_window_seconds: windowSeconds
    });
    if (error || typeof data !== "boolean") throw error || new Error("INVALID_RATE_LIMIT_RESPONSE");
    if (!data) {
      res.setHeader("Retry-After", String(windowSeconds));
      send(res, 429, { error: "RATE_LIMIT_EXCEEDED", retry_after: windowSeconds });
      return false;
    }
    return true;
  } catch (error) {
    console.error("Rate limit check failed:", error.message);
    send(res, 503, { error: "RATE_LIMIT_UNAVAILABLE" });
    return false;
  }
}
function method(req, res, allowed) {
  if (!allowed.includes(req.method)) { res.setHeader("Allow", allowed.join(", ")); send(res, 405, { error: "METHOD_NOT_ALLOWED" }); return false; }
  return true;
}
module.exports = { getSupabase, OWNER_ID, send, cookie, setSession, clearSession, getSession, activeSession, requireSession, revokeSession, requireUser, requireOwner, requireSameOrigin, checkRateLimit, method };

