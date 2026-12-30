const test=require("node:test");
const assert=require("node:assert/strict");
const {readPages}=require("../lib/read-pages");
const {inspectControls,effectiveEnv,setControl,validFlags}=require("../lib/feature-controls");
const env={CATALOG_V2_ENABLED:"true",CATALOG_RUNTIME_CONTROLS:"true",RAWG_API_KEY:"fixture",IGDB_ENABLED:"true",IGDB_CLIENT_ID:"fixture",IGDB_CLIENT_SECRET:"fixture",WIKIDATA_ENABLED:"true"};
function db(initial){
 let row=initial;return {from(table){assert.equal(table,"sc_catalog_controls");let changes,rev;return {select(){return this},eq(k,v){if(k==="revision")rev=v;return this},update(v){changes=v;return this},async maybeSingle(){if(!row)return{error:{code:"42P01"}};if(changes){if(rev!==row.revision)return{data:null};row={...row,...changes}}return {data:row}}}}};
}
test("ordered pagination reads beyond default 1000 and refuses silent overflow",async()=>{
 const rows=Array.from({length:2501},(_,id)=>({id}));
 const make=()=>({range:async(a,b)=>({data:rows.slice(a,b+1),error:null})});
 assert.equal((await readPages(make)).data.length,2501);
 assert.ok((await readPages(make,{maxRows:1000})).error);
 assert.equal((await readPages(()=>({range:async()=>({data:null,error:new Error("db")})}))).data,null);
});
test("missing runtime controls fail closed without disabling primary RAWG",async()=>{
 const e=await effectiveEnv(db(null),env);assert.equal(e.RAWG_API_KEY,"fixture");assert.equal(e.IGDB_ENABLED,"false");assert.equal(e.WIKIDATA_ENABLED,"false");
 assert.equal(await effectiveEnv(db(null),{...env,CATALOG_RUNTIME_CONTROLS:"false"}).then(x=>x.IGDB_ENABLED),"true");
});
test("owner switches require opt-in and matching revision, cannot bypass provider settings",async()=>{
 const d=db({revision:0,enabled:{catalog_v2:true,igdb:false,steam:false,omdb:false,wikidata:false}});
 assert.equal((await setControl(d,{name:"steam",enabled:true,revision:0},"123",env)).status,409);
 assert.equal((await setControl(d,{name:"__proto__",enabled:true,revision:0},"123",env)).status,400);
 assert.equal((await setControl(d,{name:"igdb",enabled:true,revision:0},"123",env)).status,200);
 assert.equal((await effectiveEnv(d,env)).IGDB_ENABLED,"true");
 assert.equal((await setControl(d,{name:"igdb",enabled:false,revision:0},"123",env)).status,409);
 assert.equal((await inspectControls(d,env)).revision,1);
 assert.equal((await setControl(d,{name:"catalog_v2",enabled:false,revision:1},"123",env)).status,200);
 assert.equal((await effectiveEnv(d,env)).CATALOG_V2_ENABLED,"false");
 assert.equal((await effectiveEnv(d,env)).IGDB_ENABLED,"false");
 assert.equal((await inspectControls(d,env)).providers.find(x=>x.name==="igdb").requested,true);
 assert.equal((await setControl(d,{name:"catalog_v2",enabled:true,revision:2},"123",env)).status,200);
 assert.equal((await effectiveEnv(d,env)).IGDB_ENABLED,"true");
 assert.equal(validFlags({igdb:"true"}),false);
});
test("locale respects explicit and scoped saved choice; unknown locales fall back to English",()=>{
 const {choose,translate}=require("../sc-i18n");
 assert.equal(choose({explicit:"en",saved:"ru",twitch:"ru-RU"}),"en");
 assert.equal(choose({saved:"ru",twitch:"en-US"}),"ru");
 assert.equal(choose({twitch:"ru-RU",browser:"en-US"}),"ru");
 assert.equal(choose({browser:"fi-FI"}),"en");
 assert.equal(translate("ИГРЫ","en"),"GAMES");
 assert.equal(translate("Произвольное название","en"),"Произвольное название");
});
test("dedupe race draft is scoped, non-destructive and not a public privileged RPC",()=>{
 const sql=require("node:fs").readFileSync("docs/catalog-v2-dedupe-race-draft.sql","utf8");
 assert.match(sql,/pg_advisory_xact_lock/);
 assert.match(sql,/existing\.twitch_user_id=new\.twitch_user_id/);
 assert.match(sql,/existing\.item_type=new\.item_type/);
 assert.match(sql,/errcode='23505'/);
 assert.match(sql,/security invoker/i);
 assert.match(sql,/revoke all on function .* from public, anon, authenticated/i);
 assert.doesNotMatch(sql,/security definer|delete from public\.collection_items/i);
});
test("creator and master list pagination bounds rendering and clamps after deletions",()=>{
 const {pageItems}=require("../search-core");
 const rows=Array.from({length:101},(_,id)=>({id}));
 assert.equal(pageItems(rows,0).items.length,50);
 assert.equal(pageItems(rows,1).items[0].id,50);
 assert.equal(pageItems(rows,2).items[0].id,100);
 assert.equal(pageItems(rows.slice(0,99),2).page,1);
 assert.equal(pageItems([],300).page,0);
 assert.equal(pageItems(rows,-1).page,0);
 for(const file of ["creator.html","admin.html"])assert.match(require("node:fs").readFileSync(file,"utf8"),/SCSearch\.pageItems\(/);
});
test("page navigation reuses filtered collection and new arrays invalidate it",()=>{
 const filter=require("../search-core").createCollectionFilter();
 const rows=[{title:"Routine",item_type:"game"},{title:"Dune",item_type:"movie"}];
 const first=filter(rows,"game","routine");
 assert.equal(filter(rows,"game","routine"),first);
 assert.equal(filter(rows,"movie","routine").items.length,0);
 const updated=[...rows,{title:"Routine 2",item_type:"game"}];
 assert.equal(filter(updated,"game","routine").items.length,2);
});
test("localization regression: both directions for user-reported headings and dynamic labels",()=>{
 const {translate,formatCounts}=require("../sc-i18n");
 const pairs=[
 ["01 // COLLECTION RECORDS","01 // ЗАПИСИ КОЛЛЕКЦИИ"],
 ["02 // RECORD BUILDER","02 // РЕДАКТОР ЗАПИСИ"],
 ["03 // SMART IMPORT // FILE","03 // ИМПОРТ ИЗ ФАЙЛА"],
 ["CHANNEL // ","КАНАЛ // "],
 ["00 // PLATFORM CONTROL · MASTER NODE","00 // УПРАВЛЕНИЕ ПЛАТФОРМОЙ"],
 ["05 // Catalog V2 · Feature controls","05 // КАТАЛОГ V2 · УПРАВЛЕНИЕ ФУНКЦИЯМИ"],
 ["OWNER WORKSPACE // ACCESS GOVERNANCE","КАБИНЕТ ВЛАДЕЛЬЦА // УПРАВЛЕНИЕ ДОСТУПОМ"],
 ["OWNER AUTHENTICATED","ВЛАДЕЛЕЦ АВТОРИЗОВАН"],
 ["DATASET SYNCED","КОЛЛЕКЦИЯ СИНХРОНИЗИРОВАНА"],
 [" · ON"," · ВКЛ"]
 ];
 for(const [en,ru] of pairs){assert.equal(translate(en,"ru"),ru);assert.equal(translate(ru,"en"),en)}
 assert.equal(formatCounts(58,5,"ru"),"58 ИГР · 5 ФИЛЬМОВ");
 assert.equal(formatCounts(21,2,"ru"),"21 ИГРА · 2 ФИЛЬМА");
 assert.equal(formatCounts(0,11,"ru"),"0 ИГР · 11 ФИЛЬМОВ");
 assert.equal(formatCounts(1,2,"en"),"1 GAME · 2 FILMS");
 assert.equal(translate("The Witcher 3: Wild Hunt","ru"),"The Witcher 3: Wild Hunt");
});
test("live locale message translation preserves suffixes and never requires a document navigation",()=>{
 const {translateMessage}=require("../sc-i18n");
 assert.equal(translateMessage("OWNER AUTHENTICATED","en","ru"),"ВЛАДЕЛЕЦ АВТОРИЗОВАН");
 assert.equal(translateMessage("ВЛАДЕЛЕЦ АВТОРИЗОВАН","ru","en"),"OWNER AUTHENTICATED");
 assert.equal(translateMessage("Добавлено · User Title","ru","en"),"Added · User Title");
 assert.equal(translateMessage("Added · User Title","en","ru"),"Добавлено · User Title");
 const source=require("node:fs").readFileSync("sc-i18n.js","utf8");
 assert.doesNotMatch(source,/\bconfirm\s*\(|location\.href\s*=/);
 assert.match(source,/sc:localechange/);
});
test("paging tolerates a 250-row server cap without extra count on later pages",async()=>{
 const rows=Array.from({length:1001},(_,id)=>({id}));const calls=[];
 const make=opts=>({range:async(a,b)=>{
  calls.push({a,b,opts});
  return {data:rows.slice(a,Math.min(b+1,a+250)),count:opts.count==="exact"?rows.length:null};
 }});
 const result=await readPages(make);
 assert.deepEqual(result.data,rows);assert.deepEqual(calls.map(x=>x.a),[0,250,500,750,1000]);
 assert.deepEqual(calls.map(x=>x.opts.count),["exact",undefined,undefined,undefined,undefined]);
 assert.ok((await readPages(make,{maxRows:1000})).error);
});
test("paging rejects an incomplete counted result or endless tiny pages; absent count remains exhaustive",async()=>{
 const r=await readPages(()=>({range:async(a)=>({count:50,data:a?[]:[{id:1}]})}));
 assert.equal(r.error.message,"COLLECTION_CHANGED_DURING_READ");
 let n=0;const limit=await readPages(()=>({range:async()=>({data:[{id:++n}]})}));
 assert.equal(limit.error.message,"COLLECTION_PAGE_LIMIT_EXCEEDED");assert.equal(n,128);
 const rows=Array.from({length:501},(_,id)=>({id}));
 const uncounted=await readPages(()=>({range:async(a,b)=>({data:rows.slice(a,Math.min(b+1,a+250))})}));
 assert.deepEqual(uncounted.data,rows);
});
