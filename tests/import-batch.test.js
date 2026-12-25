const test = require("node:test");
const assert = require("node:assert/strict");
const { applyResolvedItems } = require("../lib/import-batch");

function memoryOperations() {
  const rows = [];
  let nextId = 1;
  return {
    rows,
    async findExisting(item) {
      return {
        data: rows.find(row => row.item_type === item.item_type &&
          ((item.external_id && row.external_source === item.external_source && row.external_id === item.external_id) ||
           row.title.toLowerCase() === item.title.toLowerCase())) || null,
        error: null
      };
    },
    async insert(item) {
      rows.push({ ...item, id: String(nextId++) });
      return { error: null };
    },
    async update(id, item) {
      const row = rows.find(value => value.id === id);
      Object.assign(row, item);
    }
  };
}

const item = (title, item_type, external_source, external_id) => ({
  title, item_type, external_source, external_id
});
const entry = value => ({ job: { name: value.title }, item: value });

test("serial batch persistence adds first occurrence and skips later duplicates", async () => {
  const db = memoryOperations();
  const result = await applyResolvedItems([
    entry(item("Hades", "game", "rawg", "274755")),
    entry(item("Hades", "game", "rawg", "274755")),
    entry(item("The Matrix", "movie", "tmdb", "603")),
    entry(item("The Matrix", "movie", "tmdb", "603"))
  ], "skip", db);

  assert.deepEqual(
    { added: result.added, updated: result.updated, skipped: result.skipped, failed: result.failed },
    { added: 2, updated: 0, skipped: 2, failed: 0 }
  );
  assert.deepEqual(result.results.map(value => value.status), ["ADDED", "SKIPPED", "ADDED", "SKIPPED"]);
  assert.equal(db.rows.length, 2);
});

test("update mode updates both duplicate occurrences without inserting extra rows", async () => {
  const db = memoryOperations();
  await db.insert(item("Hades", "game", "rawg", "274755"));
  await db.insert(item("The Matrix", "movie", "tmdb", "603"));

  const result = await applyResolvedItems([
    entry(item("Hades", "game", "rawg", "274755")),
    entry(item("The Matrix", "movie", "tmdb", "603"))
  ], "update", db);

  assert.deepEqual(
    { added: result.added, updated: result.updated, skipped: result.skipped, failed: result.failed },
    { added: 0, updated: 2, skipped: 0, failed: 0 }
  );
  assert.equal(db.rows.length, 2);
});

test("catalog resolution failures remain isolated and do not stop later entries", async () => {
  const db = memoryOperations();
  const result = await applyResolvedItems([
    { job: { name: "Bad title" }, error: "CATALOG_TIMEOUT" },
    entry(item("Hades", "game", "rawg", "274755"))
  ], "skip", db);

  assert.deepEqual(result.results.map(value => value.status), ["FAILED", "ADDED"]);
  assert.equal(result.failed, 1);
  assert.equal(result.added, 1);
});
