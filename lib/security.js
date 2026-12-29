const COVER_HOSTS = new Set(["media.rawg.io", "image.tmdb.org", "cdn.cloudflare.steamstatic.com","images.igdb.com"]);
const MAX_COVER_URL_LENGTH = 2048;
const MAX_TITLE_LENGTH = 200;
const MAX_METADATA_BYTES = 16 * 1024;

function normalizeCoverUrl(value) {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.length > MAX_COVER_URL_LENGTH || value !== value.trim() || /[<>"'\\\x00-\x20]/.test(value)) {
    throw new Error("INVALID_COVER_URL");
  }
  let url;
  try { url = new URL(value); } catch (_) { throw new Error("INVALID_COVER_URL"); }
  if (url.protocol !== "https:" || !COVER_HOSTS.has(url.hostname) || url.port || url.username || url.password || url.search || url.hash) {
    throw new Error("INVALID_COVER_URL");
  }
  return url.toString();
}

function normalizeTitle(value) {
  if (typeof value !== "string") throw new Error("INVALID_TITLE");
  const title = value.trim();
  if (!title || title.length > MAX_TITLE_LENGTH || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(title)) {
    throw new Error("INVALID_TITLE");
  }
  return title;
}

function normalizeMetadata(value) {
  if (value === undefined || value === null) return {};
  if (typeof value !== "object" || Array.isArray(value)) throw new Error("INVALID_METADATA");
  let serialized;
  try { serialized = JSON.stringify(value); } catch (_) { throw new Error("INVALID_METADATA"); }
  if (Buffer.byteLength(serialized, "utf8") > MAX_METADATA_BYTES) throw new Error("METADATA_TOO_LARGE");
  return JSON.parse(serialized);
}

module.exports = { normalizeCoverUrl, normalizeTitle, normalizeMetadata };

