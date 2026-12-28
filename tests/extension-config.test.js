const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = name => fs.readFileSync(path.join(__dirname, "..", name), "utf8");

test("Twitch viewer and broadcaster config load executable code from external same-origin scripts", () => {
  for (const [htmlName, scriptName] of [["index.html", "viewer.js"], ["config.html", "config.js"]]) {
    const html = read(htmlName);
    assert.match(html, /<script src="https:\/\/extension-files\.twitch\.tv\/helper\/v1\/twitch-ext\.min\.js"><\/script>/);
    assert.ok(html.includes('<script src="./' + scriptName + '"></script>'));
    assert.doesNotMatch(html, /<script>\s*[\s\S]*?<\/script>/i);
    assert.doesNotMatch(html, /\son[a-z]+\s*=/i);
    const js = read(scriptName);
    assert.match(js, /\/api\/extension-collection\?channel_id=/);
    assert.match(js, /Twitch\.ext\.onAuthorized/);
    assert.doesNotMatch(js, /\b(alert|confirm|prompt|eval)\s*\(/);
  }
});

test("viewer and config accept only the documented API override parameter", () => {
  for (const js of [read("config.js"), read("viewer.js")]) {
    assert.match(js, /new URLSearchParams\(location\.search\)\.get\("api_base"\)/);
    assert.match(js, /collection-overlay\.vercel\.app/);
    assert.match(js, /mrnovgorodov-2382/);
  }
});

test("broadcaster config binds its copy action without inline handlers", () => {
  assert.match(read("config.html"), /id="copyIdBtn"/);
  assert.match(read("config.js"), /addEventListener\("click", copyId\)/);
});
