const test=require("node:test"),assert=require("node:assert/strict");
const {createLimiter,readLimits,retryAfter}=require("../lib/catalog-limits");
const {lookup}=require("../lib/catalog-providers");
const {collector}=require("../lib/catalog-health");
const on={CATALOG_DISTRIBUTED_LIMITS:"true"};
function db(fn){
 return {rpc(name,args){return {abortSignal:async()=>fn(name,args)}}};
}
test("disabled limiter makes no database calls; enabled limiter fails closed on denial or database error",async()=>{
 assert.equal(createLimiter(null,{}),null);
 let work=0;
 for(const response of [{data:"limited"},{data:"unavailable"},{error:{code:"missing"}},null]){
  const l=createLimiter(db(async()=>response),on);
  await assert.rejects(l.run("rawg",async()=>work++),/CATALOG_LIMIT_(BUSY|UNAVAILABLE)/);
 }
 assert.equal(work,0);
});
test("429 cooldown is bounded and matching lease released even on failure",async()=>{
 const calls=[],l=createLimiter(db((name,args)=>{calls.push({name,args});return {data:name.includes("acquire")?"granted":true}}),on);
 const e=Object.assign(new Error("upstream"),{status:429,retryAfter:"90"});
 await assert.rejects(l.run("igdb",async()=>{throw e}),/upstream/);
 assert.equal(calls.length,2);assert.equal(calls[0].args.p_token,calls[1].args.p_token);assert.equal(calls[1].args.p_cooldown,90);
 assert.equal(retryAfter("0"),30);assert.equal(retryAfter("99999"),3600);assert.equal(retryAfter("invalid"),30);
});
test("no upstream request after an abort while waiting for a distributed permit",async()=>{
 const abort=new AbortController();let ran=false,released=false;
 const l=createLimiter(db(name=>{if(name.includes("acquire")){abort.abort();return {data:"granted"}}released=true;return{data:true}}),on);
 await assert.rejects(l.run("rawg",async()=>{ran=true},abort.signal),/CATALOG_TIMEOUT/);
 assert.equal(ran,false);assert.equal(released,true);
});
test("every Wikidata HTTP request is admitted separately and denied sources degrade independently",async()=>{
 const calls=[],health=collector();
 const limiter=createLimiter(db((name,args)=>{if(name.includes("acquire"))calls.push(args.p_source);return{data:name.includes("acquire")?(args.p_source==="omdb"?"limited":"granted"):true}}),on);
 const env={CATALOG_V2_ENABLED:"true",WIKIDATA_ENABLED:"true",OMDB_ENABLED:"true",OMDB_API_KEY:"fixture",TMDB_API_KEY:"fixture"};
 const fetch=async u=>{u=new URL(u);if(u.hostname==="api.themoviedb.org")return{ok:true,json:async()=>({results:[]})};
 assert.equal(u.hostname,"www.wikidata.org");
 return {ok:true,json:async()=>u.searchParams.get("action")==="wbsearchentities"?{search:[{id:"Q1"}]}:{entities:{Q1:{id:"Q1",labels:{en:{value:"Fixture"}},claims:{P31:[{mainsnak:{datavalue:{value:{id:"Q11424"}}}}]}}}}};
 };
 const r=await lookup("movie","Fixture",{env,fetch,limiter,health});
 assert.deepEqual(r.unavailable,["omdb"]);assert.equal(r.results.length,1);assert.equal(calls.filter(s=>s==="wikidata").length,2);
 assert.equal(health.snapshot().find(x=>x.source==="omdb").rate_limited,1);
});
test("cached lookups coalesce and don't acquire additional permits",async()=>{
 let grants=0,network=0;
 const l=createLimiter(db(name=>{if(name.includes("acquire"))grants++;return {data:name.includes("acquire")?"granted":true}}),on);
 const fetch=async()=>{network++;return {ok:true,json:async()=>({results:[{name:"Routine",id:12}]})}};
 const o={env:{RAWG_API_KEY:"fixture"},fetch,limiter:l};
 await Promise.all(Array.from({length:100},()=>lookup("game","routine",o)));await lookup("game","routine",o);
 assert.equal(grants,1);assert.equal(network,1);
});
test("monitor is sanitized, strict and disabled by default",async()=>{
 const fake=db(()=>({data:["rawg","tmdb","igdb","igdb_auth","omdb","wikidata"].map(source=>({source,window_ms:1000,max_starts:3,max_inflight:2,daily_budget:500,admitted_today:10,denied_today:0,cooldown_seconds:0,lease:"secret"}))}));
 const status=await readLimits(fake,on);assert.equal(status.ready,true);assert.ok(!JSON.stringify(status).includes("secret"));assert.equal(status.sources.igdb.max_starts,3);
 assert.equal((await readLimits(fake,{})).enabled,false);assert.equal((await readLimits(db(()=>({data:[]})),on)).ready,false);
});
test("pending cache has a hard capacity and retains in-flight coalescing during distinct-query overload",async()=>{
 let release;const gate=new Promise(r=>release=r);let network=0;
 const fetch=async()=>{network++;await gate;return {ok:true,json:async()=>({results:[]})}};
 const o={env:{RAWG_API_KEY:"fixture"},fetch,rank:false,expand:false};
 const pending=Array.from({length:160},(_,i)=>lookup("game","Fixture "+i,o));
 const repeated=lookup("game","Fixture 0",o);
 await assert.rejects(lookup("game","Overload",o),/CATALOG_LOOKUP_FAILED/);
 release();await Promise.all([...pending,repeated]);assert.equal(network,160);
 await lookup("game","After completion",o);assert.equal(network,161);
});
