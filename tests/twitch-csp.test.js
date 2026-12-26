const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

test("Vercel CSP permits Twitch Extension supervisor and documented Local Test ancestors", () => {
  const config = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "vercel.json"), "utf8"));
  const csp = config.headers.find(entry => entry.source === "/(.*)")
    .headers.find(header => header.key === "Content-Security-Policy").value;
  for (const origin of [
    "https://supervisor.ext-twitch.tv",
    "https://extension-files.twitch.tv",
    "https://*.twitch.tech",
    "https://localhost.twitch.tv:*",
    "https://localhost.twitch.tech:*",
    "http://localhost.rig.twitch.tv:*",
    "https://m-localhost.twitch.tech:*",
    "https://www-localhost.twitch.tech:*",
    "https://*.twitch.local",
    "capacitor://*.twitch.tv"
  ]) assert.ok(csp.includes(origin), "Missing frame ancestor: " + origin);
});
