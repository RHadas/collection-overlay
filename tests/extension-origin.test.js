const test = require("node:test");
const assert = require("node:assert/strict");
const { isAllowedExtensionOrigin, setExtensionCors } = require("../lib/extension-origin");

test("allows the configured GitHub Pages and Vercel Preview origins", () => {
  assert.equal(isAllowedExtensionOrigin("https://rhadas.github.io"), true);
  assert.equal(isAllowedExtensionOrigin("https://collection-overlay-git-test-twitch-cur-ee0deb-mrnovgorodov-2382.vercel.app"), true);
  assert.equal(isAllowedExtensionOrigin("https://collection-overlay.vercel.app"), false);
});

test("allows Twitch Extension CDN origins", () => {
  assert.equal(isAllowedExtensionOrigin("https://abc123.ext-twitch.tv"), true);
  assert.equal(isAllowedExtensionOrigin("https://my-extension.ext-twitch.tv"), true);
  assert.equal(isAllowedExtensionOrigin("http://abc123.ext-twitch.tv"), false);
});

test("allows documented Twitch Local Test origins and local dev servers", () => {
  assert.equal(isAllowedExtensionOrigin("https://localhost.twitch.tv:3000"), true);
  assert.equal(isAllowedExtensionOrigin("http://localhost.rig.twitch.tv:3000"), true);
  assert.equal(isAllowedExtensionOrigin("https://m-localhost.twitch.tech:3000"), true);
  assert.equal(isAllowedExtensionOrigin("https://www-localhost.twitch.tech:3000"), true);
  assert.equal(isAllowedExtensionOrigin("http://localhost:3000"), true);
  assert.equal(isAllowedExtensionOrigin("https://localhost:4443"), true);
});

test("rejects arbitrary origins and does not reflect them in CORS headers", () => {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; } };
  assert.equal(isAllowedExtensionOrigin("https://evil.example"), false);
  assert.equal(setExtensionCors({ headers: { origin: "https://evil.example" } }, res), false);
  assert.deepEqual(res.headers, {});
});

test("sets a precise CORS allow-origin value for approved origins", () => {
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v; } };
  assert.equal(setExtensionCors({ headers: { origin: "https://abc123.ext-twitch.tv" } }, res), true);
  assert.deepEqual(res.headers, {
    "Access-Control-Allow-Origin": "https://abc123.ext-twitch.tv",
    "Vary": "Origin"
  });
});
