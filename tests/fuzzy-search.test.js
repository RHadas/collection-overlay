const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadSearchFunctions() {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const start = html.indexOf("  const TRANSLIT_MAP =");
  const end = html.indexOf("  function getItemImageUrl", start);
  assert.ok(start >= 0 && end > start, "Search implementation block must exist in index.html");
  const source = html.slice(start, end);
  const context = vm.createContext({});
  vm.runInContext(
    "let activeTab = 'games';\n" + source +
    "\nglobalThis.searchTest = { normalize, transliterate, levenshtein, fuzzyTokenMatch, buildSearchEntry, scoreEntry };",
    context
  );
  return context.searchTest;
}

const search = loadSearchFunctions();
const entry = (title, tags = []) => search.buildSearchEntry(
  { title, sub: "", meta: "", desc: "", tags }, "games", "GAMES"
);

test("normalizes case, punctuation, diacritics and Russian ё", () => {
  assert.equal(search.normalize("  CYBERPUNK—2077  "), "cyberpunk 2077");
  assert.equal(search.normalize("Ёжик"), "ежик");
});

test("transliterates Russian titles and preserves common Russian aliases", () => {
  assert.equal(search.transliterate("ведьмак"), "vedmak");
  const witcher = entry("The Witcher 3: Wild Hunt");
  assert.ok(witcher.aliases.includes("ведьмак"));
  assert.ok(search.scoreEntry(witcher, "ведмак 3") > 500);
});

test("matches common typos in Latin and Cyrillic game names", () => {
  assert.ok(search.fuzzyTokenMatch("cyberpnk", "cyberpunk") > 0);
  assert.ok(search.scoreEntry(entry("Cyberpunk 2077"), "cyberpnk 2077") > 500);
  assert.ok(search.scoreEntry(entry("Elden Ring"), "элденринг") > 500);
  assert.ok(search.scoreEntry(entry("Portal 2"), "партал 2") > 500);
});

test("scores a result when multiple query tokens are independently imperfect", () => {
  assert.ok(search.scoreEntry(entry("Red Dead Redemption 2"), "red ded redemshn 2") > 500);
});

test("keeps an unrelated query below the viewer's visible-result threshold", () => {
  // Entries in the active tab receive a small ranking boost (15 points),
  // while the viewer only displays matches scoring above 35.
  assert.ok(search.scoreEntry(entry("The Witcher 3: Wild Hunt"), "minecraft") <= 35);
});
