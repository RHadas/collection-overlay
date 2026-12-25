const { getSupabase, send, method, checkRateLimit } = require("../lib/server");
const { toOverlayItem } = require("../lib/overlay-mapper");
const { createExtensionCollectionHandler } = require("../lib/public-collection-handler");

const GITHUB_PAGES_ORIGIN = "https://rhadas.github.io";
function setCors(req, res) {
  const origin = String(req.headers.origin || "");
  const isPreview = /^https:\/\/collection-overlay(?:-[a-z0-9-]+)?-mrnovgorodov-2382\.vercel\.app$/i.test(origin);
  if (origin === GITHUB_PAGES_ORIGIN || isPreview) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
}

module.exports = createExtensionCollectionHandler({
  getSupabase,
  send,
  method,
  checkRateLimit,
  toOverlayItem,
  setCors
});
