const { getSupabase, send, method, checkRateLimit } = require("../lib/server");
const { toOverlayItem } = require("../lib/overlay-mapper");
const { createExtensionCollectionHandler } = require("../lib/public-collection-handler");

const { setExtensionCors } = require("../lib/extension-origin");

module.exports = createExtensionCollectionHandler({
  getSupabase,
  send,
  method,
  checkRateLimit,
  toOverlayItem,
  setCors: setExtensionCors
});
