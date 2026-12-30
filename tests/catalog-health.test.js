const test=require("node:test"),assert=require("node:assert/strict");
const {collector,createHealth,flushHealth,readHealth}=require("../lib/catalog-health");
const {lookup}=require("../lib/catalog-providers");
const {inspectControls}=require("../lib/feature-controls");
const {smoke}=require("../scripts/live-catalog-smoke.cjs");
const {fetchPage}=require("../lib/steam-catalog-api");
test("passive collector observes actual operation, cache coalescing, rate limit and failed retry",async()=>{
 const health=collector();let calls=0;
 const fetch=async()=>{calls++;return calls===1?{ok:false,status:429}:{ok:true,json:async()=>({results:[{name:"Routine",id:12}]})}};
 const opts={env:{RAWG_API_KEY:"fixture-secret"},fetch,health};
 await assert.rejects(lookup("game","routine",opts),/CATALOG_LOOKUP_FAILED/);
 await Promise.all(Array.from({length:100},()=>lookup("game","routine",opts)));
 const [r]=health.snapshot();assert.equal(calls,2);assert.equal(r.attempts,2);assert.equal(r.successes,1);assert.equal(r.rate_limited,1);assert.equal(r.cache_hits,99);
 assert.equal(JSON.stringify(r).includes("fixture-secret"),false);assert.equal(JSON.stringify(r).includes("routine"),false);
 health.observe("user_token","ok",1);assert.equal(health.snapshot().length,1);
});
test("monitoring disabled by default; optional writes are batched and fail open",async()=>{
 assert.equal(createHealth({}),null);const health=createHealth({CATALOG_HEALTH_PERSIST:"true"});health.observe("steam","not_ready",1);
 let n=0;const db={rpc(name,{observations}){n++;assert.equal(name,"sc_record_catalog_health");assert.equal(observations[0].not_ready,1);return{abortSignal:async()=>{throw new Error("private")}}}};
 await flushHealth(db,health);await flushHealth(db,null);assert.equal(n,1);
});
test("owner health reports configured/effective status without raw data or network probes",async()=>{
 const env={CATALOG_V2_ENABLED:"true",STEAM_CATALOG_ENABLED:"true",RAWG_API_KEY:"secret"};
 const db={from(){throw new Error("must not query")}},control=await inspectControls(db,env),h=await readHealth(db,control,env);
 assert.equal(h.monitoring,false);assert.equal(h.sources.length,6);assert.equal(h.sources.find(x=>x.source==="rawg").active,true);
 assert.equal(h.sources.find(x=>x.source==="steam").index_ready,false);
 const paused={providers:control.providers.map(x=>({...x,enabled:false}))};
 const fake={from(){return{select:async()=>({data:[{source:"rawg",attempts:2,successes:1,errors:1,total_ms:100,last_outcome:"ok",last_at:"2026-01-01",secret:"key"}]})}}};
 const a=await readHealth(fake,paused,{...env,CATALOG_HEALTH_PERSIST:"true"});assert.equal(a.ready,true);assert.equal(a.sources.find(x=>x.source==="steam").active,false);assert.equal(a.sources.find(x=>x.source==="rawg").average_ms,50);assert.ok(!JSON.stringify(a).includes("secret"));
});
test("Steam contract uses documented endpoint and cursor, filters invalid rows, rejects cycles",async()=>{
 let url;const fetch=async u=>{url=new URL(u);return{ok:true,json:async()=>({response:{apps:[{appid:606160,name:"ROUTINE"},{appid:1,name:"bad"}],have_more_results:true,last_appid:606160}})}};
 const r=await fetchPage("fixture",606159,100,fetch);assert.equal(url.hostname,"partner.steam-api.com");assert.equal(JSON.parse(url.searchParams.get("input_json")).last_appid,606159);assert.deepEqual(r.apps,[{appid:606160,name:"ROUTINE"}]);
 await assert.rejects(fetchPage("fixture",606160,100,fetch),/INVALID_STEAM_CURSOR/);
});
test("live harness never uses production key or network without explicit authorization",async()=>{
 const fetch=async()=>{throw new Error("network not expected")};
 assert.equal((await smoke("rawg",{RAWG_API_KEY:"production"},fetch)).status,"not_authorized");
 assert.equal((await smoke("rawg",{RAWG_API_KEY:"production",SC_TEST_LIVE_CATALOG:"yes"},fetch)).status,"missing_test_credential");
 const result=await smoke("tmdb",{SC_TEST_LIVE_CATALOG:"yes",SC_TEST_TMDB_API_KEY:"fixture"},async()=>({ok:true,json:async()=>({movie_results:[{id:603,title:"The Matrix"}]})}));
 assert.deepEqual(result,{source:"tmdb",status:"pass",requests:1});
});
test("Wikidata smoke accepts numeric-id class, map key identity, unique cross IDs; mismatch has only shape diagnostics",async()=>{
 const claim=value=>({mainsnak:{datavalue:{value}}});
 const fixture={id:"Q83495",labels:{en:{value:"The Matrix"}},claims:{P31:[claim({"entity-type":"item","numeric-id":11424})],P345:[claim("tt0133093")],P4947:[claim("603")]}};
 const input={SC_TEST_LIVE_CATALOG:"yes"};
 const respond=e=>async()=>({ok:true,json:async()=>({entities:{Q83495:e}})});
 assert.deepEqual(await smoke("wikidata",input,respond(fixture)),{source:"wikidata",status:"pass",requests:1});
 const defaultLabel={...fixture,labels:{mul:{value:"The Matrix"}}};
 assert.equal((await smoke("wikidata",input,async u=>{assert.equal(new URL(u).searchParams.get("languages"),"en|mul");return respond(defaultLabel)()})).status,"pass");
 const {id,...withoutId}=fixture;
 assert.equal((await smoke("wikidata",input,respond(withoutId))).status,"pass");
 const mismatch=await smoke("wikidata",input,respond({...fixture,claims:{...fixture.claims,P345:[claim("tt0133093"),claim("tt1234567")]}}));
 assert.equal(mismatch.status,"contract_mismatch");assert.equal(mismatch.diagnostics.has_unique_imdb,false);assert.equal(mismatch.diagnostics.has_unique_tmdb,true);assert.ok(!JSON.stringify(mismatch).includes("tt0133093"));
 assert.equal((await smoke("wikidata",input,respond({...fixture,id:"Q111"}))).diagnostics.entity_found,false);
});
test("Wikidata Russian title smoke requires two real-shape responses, filters non-films and verifies cross IDs",async()=>{
 const claim=value=>({mainsnak:{datavalue:{value}}});
 const movie={id:"Q83495",labels:{ru:{value:"Матрица"},en:{value:"The Matrix"}},claims:{P31:[claim({id:"Q11424"})],P345:[claim("tt0133093")],P4947:[claim("603")]}};
 const input={SC_TEST_LIVE_CATALOG:"yes"};
 let calls=0;
 const result=await smoke("wikidata-search",input,async u=>{
  calls++;const params=new URL(u).searchParams;
  if(calls===1){assert.equal(params.get("action"),"wbsearchentities");assert.equal(params.get("language"),"ru");assert.equal(params.get("search"),"Матрица");return{ok:true,json:async()=>({search:[{id:"Q83495"},{id:"Q123"}]})};}
  assert.equal(params.get("ids"),"Q83495|Q123");
  return{ok:true,json:async()=>({entities:{Q83495:movie,Q123:{id:"Q123",labels:{ru:{value:"Матрица"}},claims:{P31:[claim({id:"Q5"})]}}}})};
 });
 assert.deepEqual(result,{source:"wikidata-search",status:"pass",requests:2});
});
test("test key smoke now checks routine title and localized film title as well as direct identity",async()=>{
 const input={SC_TEST_LIVE_CATALOG:"yes",SC_TEST_RAWG_API_KEY:"fixture",SC_TEST_TMDB_API_KEY:"fixture",SC_TEST_OMDB_API_KEY:"fixture"};
 const rawg=await smoke("rawg-search",input,async u=>{assert.equal(new URL(u).searchParams.get("search").toLowerCase(),"routine");return{ok:true,json:async()=>({results:[{name:"ROUTINE",id:12}]})}});
 assert.equal(rawg.status,"pass");
 const tmdb=await smoke("tmdb-search",input,async u=>{const p=new URL(u).searchParams;assert.equal(p.get("language"),"ru-RU");assert.ok(p.get("query"));return{ok:true,json:async()=>({results:[{id:603,title:"Матрица",original_title:"The Matrix"}]})}});
 assert.equal(tmdb.status,"pass");
 const omdb=await smoke("omdb-search",input,async u=>{assert.ok(new URL(u).searchParams.get("s"));return{ok:true,json:async()=>({Response:"True",Search:[{imdbID:"tt0133093",Title:"The Matrix",Type:"movie",Year:"1999"}]})}});
 assert.equal(omdb.status,"pass");
});
