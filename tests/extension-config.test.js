const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = name => fs.readFileSync(path.join(__dirname, "..", name), "utf8");

test("broadcaster config reads live counts from the same Supabase API as the viewer", () => {
  const config = read("config.html");
  const viewer = read("index.html");
  assert.match(config, /\/api\/extension-collection\?channel_id=/);
  assert.match(viewer, /\/api\/extension-collection\?channel_id=/);
  assert.match(config, /getApiBase\(\)/);
  assert.match(viewer, /getApiBase\(\)/);
  assert.doesNotMatch(config, /rhadas\.github\.io\/collection-overlay\/(?:data|lists)/);
  assert.match(config, /CHANNEL_NOT_APPROVED/);
});

test("viewer and config accept only the documented API override parameter", () => {
  for (const html of [read("config.html"), read("index.html")]) {
    assert.match(html, /new URLSearchParams\(location\.search\)\.get\("api_base"\)/);
    assert.match(html, /collection-overlay\.vercel\.app/);
    assert.match(html, /mrnovgorodov-2382/);
  }
});
