const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const {parseJobs}=require("../lib/import-parse"),{enrichmentPatch}=require("../lib/import-enrich"),{selectCatalogMatch}=require("../lib/import-classifier");
test("TXT sections, Russian prefixes and BOM",()=>{
  assert.deepEqual(parseJobs("\uFEFF# games\nPortal 2\nфильм: Интерстеллар"),[
    {name:"Portal 2",type:"game",explicit:true},{name:"Интерстеллар",type:"movie",explicit:true}]);
});
test("CSV headers and quoted commas",()=>{
  assert.deepEqual(parseJobs('type,title\nmovie,"Paris, Texas"\ngame,Portal 2',"csv").map(x=>[x.name,x.type]),[["Paris, Texas","movie"],["Portal 2","game"]]);
});
test("JSON title lists accept mixed records without silently importing wrong types",()=>{
  assert.deepEqual(parseJobs('{"games":[{"title":"Portal 2"}],"movies":["Дюна"]}',"json").map(x=>x.type),["game","movie"]);
  assert.throws(()=>parseJobs('[{"title":"x","type":"unknown"}]',"json"),/INVALID_IMPORT_TYPE/);
  assert.throws(()=>parseJobs('{"games":false}',"json"),/INVALID_IMPORT_JSON/);
});
test("repeat import preserves user rating, description, original title and cover",()=>{
  const existing={title:"Дюна",external_source:"tmdb",external_id:"7",cover_url:"custom",metadata:{legacy:{score:"10",desc:"My notes"},rating:10}};
  const incoming={title:"Dune",external_source:"tmdb",external_id:"7",cover_url:"catalog",metadata:{rating:7,overview:"plot"}};
  assert.deepEqual(enrichmentPatch(existing,incoming),{metadata:{legacy:{score:"10",desc:"My notes"},rating:10,overview:"plot"}});
  assert.deepEqual(enrichmentPatch({...existing,metadata:{...existing.metadata,overview:"plot"}},incoming),{});
});
test("manual enrichment does not overwrite existing data",()=>{
  assert.deepEqual(enrichmentPatch({title:"Portal 2",external_source:"manual",metadata:{notes:"keep"}},{title:"Portal 2",external_source:"rawg",external_id:"1",metadata:{released:"2011"}}),{external_source:"rawg",external_id:"1",metadata:{notes:"keep",released:"2011"}});
});
test("ambiguous same-type exact matches require review",()=>{
  assert.equal(selectCatalogMatch("Dune",[{title:"Dune",item_type:"movie",external_id:"1"},{title:"Dune",item_type:"movie",external_id:"2"}]).confident,false);
});
test("viewer search filters strictly by active tab and retains fuzzy matching",()=>{
  const source=fs.readFileSync("viewer.js","utf8");
  const start=source.indexOf("  const {normalize,buildSearchEntry,scoreEntry}=SCSearch;"),end=source.indexOf("  function getItemImageUrl",start);
  const a=source.indexOf("  function getFilteredEntries()"),b=source.indexOf("  function renderTabs()",a);
  const result=vm.runInNewContext(`let activeTab="games",searchQuery="cyberpnk";const DATA={games:[{title:"Cyberpunk 2077"}],movies:[{title:"Cyberpunk"}]},TABS=[{id:"games",short:"GAME"},{id:"movies",short:"FILM"}];`+source.slice(start,end)+source.slice(a,b)+`rebuildSearchIndex(); const games=getFilteredEntries().entries;activeTab="movies";[games.map(x=>x.tabId).join(),getFilteredEntries().entries.map(x=>x.tabId).join()]`,{SCSearch:require("../search-core")});
  assert.equal(result.join("|"),"games|movies");
});
test("owner and creator bindings reference existing DOM IDs",()=>{
  for(const name of ["admin.html","creator.html"]){
    const src=fs.readFileSync(name,"utf8"),[html,js]=src.split("<script>");
    const ids=new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(x=>x[1]));
    for(const [,id] of js.matchAll(/(?:\$|el)\("([^"]+)"\)/g))assert.ok(ids.has(id),name+": "+id);
  }
});
