const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const js=fs.readFileSync("viewer.js","utf8"),html=fs.readFileSync("index.html","utf8");
const start=js.indexOf("  function visiblePageNumbers"),end=js.indexOf("  function renderList",start);
const windowOf=vm.runInNewContext(js.slice(start,end)+"\nvisiblePageNumbers");
test("58 items: ordered three-page window at start, middle and end",()=>{
 for(const [page,pages] of [[1,[1,2,3]],[3,[2,3,4]],[6,[4,5,6]]])assert.deepEqual(Array.from(windowOf(page,6,3)),pages);
});
test("large lists keep bounded ordered windows and current page accessible",()=>{
 for(const total of [1,2,3,6,50,100,1000])for(const current of [1,Math.ceil(total/2),total])for(const limit of [3,5]){
  const list=Array.from(windowOf(current,total,limit));
  assert.equal(list.length,Math.min(total,limit));assert.ok(list.includes(current));
  assert.ok(list.every((p,i)=>p>=1&&p<=total&&(!i||p===list[i-1]+1)));
 }
});
test("pagination counter is unbreakable while layout can wrap controls as a unit",()=>{
 const css=selector=>html.slice(html.indexOf(selector+" {"),html.indexOf("}",html.indexOf(selector+" {"))+1);
 assert.match(css(".pagination"),/flex-wrap:\s*wrap/);
 assert.match(css(".page-info"),/white-space:\s*nowrap/);
 assert.match(css(".page-info"),/flex:\s*0 0 auto/);
 assert.match(js,/visiblePageNumbers\(currentPage, totalPages, IS_TWITCH_MODE \? 3 : 5\)/);
 assert.match(js,/aria-current","page"/);
});
