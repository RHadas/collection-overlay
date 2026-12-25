const { send, clearSession } = require("../lib/server");
module.exports = async function handler(req, res) {
  if (req.method !== "POST") return send(res, 405, { error: "METHOD_NOT_ALLOWED" });
  clearSession(res); return send(res, 200, { ok: true });
};