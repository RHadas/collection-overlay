const test = require("node:test");
const assert = require("node:assert/strict");
const { normalizeCoverUrl, normalizeTitle, normalizeMetadata } = require("../lib/security");

test("accepts HTTPS image URLs and canonicalizes them", () => {
  assert.equal(normalizeCoverUrl("https://image.tmdb.org/t/p/w500/poster.jpg"), "https://image.tmdb.org/t/p/w500/poster.jpg");
  assert.equal(normalizeCoverUrl(null), null);
});

test("rejects active-content, insecure and credential-bearing image URLs", () => {
  for (const value of [
    "javascript:alert(1)",
    "data:image/svg+xml,<svg onload=alert(1)>",
    "http://example.com/image.jpg",
    "https://user:pass@example.com/image.jpg",
    "https://example.com/\" onerror=alert(1)"
  ]) assert.throws(() => normalizeCoverUrl(value), { message: "INVALID_COVER_URL" });
});

test("limits title size and rejects control characters", () => {
  assert.equal(normalizeTitle("  Hades  "), "Hades");
  assert.throws(() => normalizeTitle("x".repeat(201)), { message: "INVALID_TITLE" });
  assert.throws(() => normalizeTitle("bad\u0000title"), { message: "INVALID_TITLE" });
});

test("accepts bounded object metadata and rejects arrays or oversized payloads", () => {
  assert.deepEqual(normalizeMetadata({ released: "2020" }), { released: "2020" });
  assert.throws(() => normalizeMetadata(["unexpected"]), { message: "INVALID_METADATA" });
  assert.throws(() => normalizeMetadata({ text: "x".repeat(17000) }), { message: "METADATA_TOO_LARGE" });
});

test("rejects private, tracking and unapproved image URLs while allowing known CDN covers",()=>{
 for(const value of ["https://127.0.0.1/a.png","https://evil.example/track.jpg","https://media.rawg.io.evil.example/a.jpg","https://image.tmdb.org:444/a.jpg","https://image.tmdb.org/a.jpg?tracking=1"])assert.throws(()=>normalizeCoverUrl(value),{message:"INVALID_COVER_URL"});
 assert.equal(normalizeCoverUrl("https://cdn.cloudflare.steamstatic.com/steam/apps/42/header.jpg"),"https://cdn.cloudflare.steamstatic.com/steam/apps/42/header.jpg");
});
