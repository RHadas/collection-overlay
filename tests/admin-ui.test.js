const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.join(__dirname,"..");
const read=name=>fs.readFileSync(path.join(root,name),"utf8");

test("owner profile links to the integrated admin, not a separate Platform Control page",()=>{
  const page=read("streamers.html");
  assert.match(page,/account_role==="owner"[^;]*href="\\/admin\\.html"/);
  assert.doesNotMatch(page,/platform-admin\\.html/);
});

test("legacy Platform Control URL redirects to the integrated owner admin",()=>{
  const page=read("platform-admin.html");
  assert.match(page,/http-equiv="refresh" content="0;url=\\/admin\\.html"/);
  assert.match(page,/location\\.replace\\("\\/admin\\.html"\\)/);
});

test("owner admin has no manual duplicate-cleanup or manual import action",()=>{
  const page=read("admin.html");
  assert.doesNotMatch(page,/cleanDuplicatesInData|Удалить дубликаты|Проверить дубликаты/i);
  assert.doesNotMatch(page,/onclick=["']startImport\\(/i);
  assert.match(page,/importAdminFile/);
});

test("Creator Console import is file-driven and has no manual duplicate controls",()=>{
  const page=read("streamers.html");
  assert.match(page,/runBulkImport/);
  assert.doesNotMatch(page,/id=["'](?:importBtn|dupMode|bulkText)["']/);
  assert.doesNotMatch(page,/platform-admin\\.html/);
});
