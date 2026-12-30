const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const search = require("../search-core");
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

test("GTA in both layouts finds the franchise, and numbered queries never confuse sequels",()=>{
 const items=["Grand Theft Auto V","Grand Theft Auto VI","Grand Theft Auto: San Andreas","Elden Ring","Cyberpunk 2077"].map(title=>({title,item_type:"game"}));
 for(const q of ["GTA","ГТА","гта"])assert.deepEqual(search.filterItems(items,q).map(x=>x.title),items.slice(0,3).map(x=>x.title));
 for(const q of ["GTA 5","гта5","GTA V"])assert.deepEqual(search.filterItems(items,q).map(x=>x.title),["Grand Theft Auto V"]);
 assert.deepEqual(search.filterItems(items,"ГТА VI").map(x=>x.title),["Grand Theft Auto VI"]);
 assert.deepEqual(search.filterItems(items,"гта 7"),[]);
 assert.deepEqual(search.filterItems(items,"cyberpnk").map(x=>x.title),["Cyberpunk 2077"]);
});
test("local search finds TMDB original title, translations, abbreviations and metadata",()=>{
 const movies=[{title:"Матрица",item_type:"movie",metadata:{original_title:"The Matrix",release_date:"1999-03-31"}},{title:"Интерстеллар",item_type:"movie"}];
 assert.equal(search.filterItems(movies,"matrix")[0].title,"Матрица");
 assert.equal(search.filterItems(movies,"1999")[0].title,"Матрица");
 assert.equal(search.filterItems(movies,"interstellar")[0].title,"Интерстеллар");
 assert.equal(search.filterItems([{title:"Counter-Strike 2",item_type:"game"}],"кс2")[0].title,"Counter-Strike 2");
});
test("provider query expansion stays within requested media type and uses one known canonical query",()=>{
 assert.equal(search.catalogQuery("гта","game"),"Grand Theft Auto");
 assert.equal(search.catalogQuery("GTA5","game"),"Grand Theft Auto V");
 assert.equal(search.catalogQuery("гта 6","game"),"Grand Theft Auto VI");
 assert.equal(search.catalogQuery("cyberpnk","game"),"Cyberpunk");
 assert.equal(search.catalogQuery("матрица","movie"),"The Matrix");
 assert.equal(search.catalogQuery("гта","movie"),"гта");
 assert.equal(search.catalogQuery("unknown title","game"),"unknown title");
});
test("account filter tolerates login typos, never treats numeric IDs as fuzzy identities",()=>{
 const a=[{display_name:"Arcannof",twitch_login:"arcannof",twitch_user_id:"12345"},{display_name:"Other",twitch_login:"other",twitch_user_id:"12346"}];
 assert.deepEqual(search.filterAccounts(a,"arcannf"),[a[0]]);
 assert.deepEqual(search.filterAccounts(a,"12345"),[a[0]]);
 assert.deepEqual(search.filterAccounts(a,"12347"),[]);
});

test("Matrix relevance: short prefix, Cyrillic, transposition, articles and unrelated candidates",()=>{
 const movies=[
  {title:"The Dark Knight",item_type:"movie",metadata:{original_title:"Тёмный рыцарь",genres:["Action"],release_date:"2008-07-16"},personal_comment:"Matrix fan"},
  {title:"The Matrix Reloaded",item_type:"movie",metadata:{original_title:"Матрица: Перезагрузка",release_date:"2003-05-15"}},
  {title:"The Matrix",item_type:"movie",metadata:{original_title:"Матрица",release_date:"1999-03-31"}},
  {title:"Interstellar",item_type:"movie",metadata:{original_title:"Интерстеллар"}}
 ];
 for(const q of ["m","м","matrix","The Matrix","матрица","matirx","матирца","matrx"]){
  const found=search.filterItems(movies,q).map(x=>x.title);
  assert.deepEqual(found.slice().sort(),["The Matrix","The Matrix Reloaded"].sort(),q);
  if(q.length>=4)assert.equal(found[0],"The Matrix",q);
 }
 assert.deepEqual(search.filterItems(movies,"dark matrix"),[]);
 assert.deepEqual(search.filterItems(movies,"zzzzzz"),[]);
 assert.deepEqual(search.filterItems(movies,"matrix 1999"),[movies[2]]);
 assert.deepEqual(search.filterItems(movies,"action"),[movies[0]]);
 assert.deepEqual(search.filterItems(movies,"dark knight"),[movies[0]]);
});
test("alternate titles returned publicly are searchable and comments are not title evidence",()=>{
 const game={title:"Unknown English",alternative_titles:["Другая игра"],desc:"Matrix"};
 assert.deepEqual(search.filterItems([game],"другая игра"),[game]);
 assert.deepEqual(search.filterItems([game],"matrix"),[]);
});
