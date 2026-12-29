const { send, clearSession, requireSameOrigin, getSession, getSupabase, revokeSession } = require("../lib/server");
module.exports = async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "METHOD_NOT_ALLOWED" });
  if (!requireSameOrigin(req, res)) return;
  try { if(getSession(req)) await revokeSession(req,getSupabase()); }
  catch (_) { return send(res,503,{error:"SESSION_REVOKE_UNAVAILABLE"}); }
  clearSession(res); return send(res, 200, { ok: true });
};
