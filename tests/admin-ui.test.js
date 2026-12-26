const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.join(__dirname,"..");
const read=name=>fs.readFileSync(path.join(root,name),"utf8");

test("owner profile links to the integrated admin, not a separate Platform Control page",()=>{
  const page=read("streamers.html");
  assert.ok(page.includes('account_role==="owner"'));
  assert.ok(page.includes('href="/admin.html"'));
  assert.ok(!page.includes("platform-admin.html"));
});

test("legacy Platform Control URL redirects to the integrated owner admin",()=>{
  const page=read("platform-admin.html");
  assert.ok(page.includes('http-equiv="refresh" content="0;url=/admin.html"'));
  assert.ok(page.includes('location.replace("/admin.html")'));
});

test("owner admin has no manual duplicate-cleanup or manual import action",()=>{
  const page=read("admin.html");
  assert.doesNotMatch(page,/cleanDuplicatesInData|Удалить дубликаты|Проверить дубликаты/i);
  assert.ok(!page.includes('onclick="startImport()'));
  assert.ok(page.includes("importAdminFile"));
});

test("Creator Console import is file-driven and has no manual duplicate controls",()=>{
  const page=read("streamers.html");
  assert.ok(page.includes("runBulkImport"));
  assert.ok(!page.includes('id="importBtn"'));
  assert.ok(!page.includes('id="dupMode"'));
  assert.ok(!page.includes('id="bulkText"'));
  assert.ok(!page.includes("platform-admin.html"));
});
