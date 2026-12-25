const test = require("node:test");
const assert = require("node:assert/strict");
const { toOverlayItem } = require("../lib/overlay-mapper");

test("preserves legacy game details and Steam app id", () => {
  const item = toOverlayItem({
    id: "db-game-1", item_type: "game", title: "Elden Ring", cover_url: null,
    metadata: { legacy: {
      id: "g1", appid: 1245620, title: "Elden Ring", sub: "Action RPG",
      tags: ["soulslike"], score: "10", meta: "PC · 2022",
      desc: "Completed", rating: "Оценка: 10 / 10"
    } }
  });
  assert.equal(item.id, "db-game-1");
  assert.equal(item.appid, 1245620);
  assert.equal(item.title, "Elden Ring");
  assert.equal(item.sub, "Action RPG");
  assert.deepEqual(item.tags, ["soulslike"]);
  assert.equal(item.score, "10");
  assert.equal(item.desc, "Completed");
});

test("maps TMDB poster to the overlay movie cover", () => {
  const item = toOverlayItem({
    id: "db-movie-1", item_type: "movie", title: "The Matrix",
    cover_url: "https://image.tmdb.org/t/p/w500/matrix.jpg",
    metadata: { release_date: "1999-03-31", overview: "A film." }
  });
  assert.equal(item.cover, "https://image.tmdb.org/t/p/w500/matrix.jpg");
  assert.equal(item.meta, "1999-03-31");
  assert.equal(item.desc, "A film.");
});

test("maps new RAWG records without legacy metadata", () => {
  const item = toOverlayItem({
    id: "db-game-2", item_type: "game", title: "Hades",
    cover_url: "https://example.test/hades.jpg",
    metadata: { released: "2020-09-17", rating: 4.4, genres: ["Action", "RPG"] }
  });
  assert.equal(item.cover, "https://example.test/hades.jpg");
  assert.equal(item.sub, "Action / RPG");
  assert.equal(item.meta, "2020-09-17");
  assert.equal(item.score, "4.4");
  assert.equal(item.rating, "Оценка: 4.4");
});

test("does not pass through unsafe legacy image URLs", () => {
  const item = toOverlayItem({
    id: "legacy-unsafe", item_type: "game", title: "Unsafe",
    cover_url: null,
    metadata: { legacy: { cover: "javascript:alert(1)", title: "Unsafe" } }
  });
  assert.equal(item.cover, null);
});
