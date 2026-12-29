const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const root=path.join(__dirname,"..");
const read=name=>fs.readFileSync(path.join(root,name),"utf8");

test("Creator Console exposes no Platform Control or owner-admin entry point",()=>{
  const page=read("creator.html");
  assert.doesNotMatch(page,/OWNER ADMIN|Platform Control|platform-admin\.html|href=["']\/admin\.html/);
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
  assert.ok(page.includes("pcCollectionFile"));
  assert.doesNotMatch(page,/id="ghToken"|saveToGitHub\(/);
});

test("Creator Console import is file-driven and has no manual duplicate controls",()=>{
  const page=read("creator.html");
  assert.ok(page.includes("runBulkImport"));
  assert.ok(!page.includes('id="importBtn"'));
  assert.ok(!page.includes('id="dupMode"'));
  assert.ok(!page.includes('id="bulkText"'));
  assert.ok(!page.includes("platform-admin.html"));
});

test("Creator Console has a unique release marker and legacy entry is a redirect",()=>{
  const creator=read("creator.html"), legacy=read("streamers.html");
  assert.match(creator,/<meta name="sc-ui-version" content="SC-20261229-R9">/);
  assert.match(creator,/BUILD SC-20261229-R9/);
  assert.match(legacy,/location\.replace\("\.\/creator\.html"\+location\.search\+location\.hash\)/);
  assert.doesNotMatch(legacy,/BULK INGEST|Platform Control|id="dashboard"/i);
  const config=JSON.parse(read("vercel.json"));
  assert.deepEqual(config.redirects.find(r=>r.source==="/streamers.html"),{source:"/streamers.html",destination:"/creator.html",permanent:false});
  const headers=config.headers.find(h=>h.source==="/creator.html").headers;
  for(const name of ["Cache-Control","CDN-Cache-Control","Vercel-CDN-Cache-Control"]) assert.match(headers.find(h=>h.key===name).value,/no-store/);
  assert.equal(headers.find(h=>h.key==="X-SC-UI-Version").value,"SC-20261229-R9");
  for(const file of ["api/auth-twitch.js","api/auth-callback.js"]) {
    assert.match(read(file),/\/creator\.html/);
    assert.doesNotMatch(read(file),/\/streamers\.html/);
  }
});

test("owner collection tools include catalog, file import and delete with selected-channel scope",()=>{
  const page=read("admin.html");
  for(const id of ["pcCollectionAdd","pcCollectionImport","pcCollectionFile","pcCatalogQuery","pcCatalogSearch"]) assert.ok(page.includes('id="'+id+'"'));
  assert.match(page,/data-pc-delete-collection/);
  assert.match(page,/scope\("\/api\/import",id\)/);
  assert.match(page,/collection_for=/);
  const headers=JSON.parse(read("vercel.json")).headers.find(x=>x.source==="/admin.html").headers;
  assert.equal(headers.find(x=>x.key==="X-Frame-Options").value,"DENY");
  assert.match(headers.find(x=>x.key==="Content-Security-Policy").value,/frame-ancestors 'none'/);
  assert.match(headers.find(x=>x.key==="Cache-Control").value,/no-store/);
});

test("both Creator Console and live Master editor expose personal rating/comment with fixed completion status",()=>{
 for(const id of ["personalRating","personalComment","reviewStatus","copyModeratorLink"])assert.ok(read("creator.html").includes('id="'+id+'"'));
 for(const id of ["pcEditRating","pcEditComment","pcEditReviewStatus","pcMyCollection"])assert.ok(read("admin.html").includes('id="'+id+'"'));
 assert.match(read("creator.html"),/personal_rating:\$\("personalRating"\)/);
 assert.match(read("admin.html"),/personal_rating:el\("pcEditRating"\)/);
 assert.match(read("admin.html"),/action:"revoke_moderator"/);
 assert.doesNotMatch(read("creator.html"),/id="reviewStatus"[^>]*>В планах/);
});
