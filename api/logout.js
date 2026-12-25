const { send, clearSession, requireSameOrigin } = require("../lib/server");
module.exports = async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "METHOD_NOT_ALLOWED" });
  if (!requireSameOrigin(req, res)) return;
  clearSession(res); return send(res, 200, { ok: true });
};