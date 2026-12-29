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
 const d=db({revision:0,enabled:{igdb:false,steam:false,omdb:false,wikidata:false}});
 assert.equal((await setControl(d,{name:"steam",enabled:true,revision:0},"123",env)).status,409);
 assert.equal((await setControl(d,{name:"__proto__",enabled:true,revision:0},"123",env)).status,400);
 assert.equal((await setControl(d,{name:"igdb",enabled:true,revision:0},"123",env)).status,200);
 assert.equal((await effectiveEnv(d,env)).IGDB_ENABLED,"true");
 assert.equal((await setControl(d,{name:"igdb",enabled:false,revision:0},"123",env)).status,409);
 assert.equal((await inspectControls(d,env)).revision,1);
 assert.equal(validFlags({igdb:"true"}),false);
});
