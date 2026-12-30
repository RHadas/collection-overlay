// HTTP contract with the actual Supabase JS client and disposable PostgREST.
// Fixed localhost only. No Supabase credentials, Auth, Vault or paid resources.
const assert=require("node:assert/strict");
const {createHmac}=require("node:crypto");
const {createClient}=require("@supabase/supabase-js");
const {inspectControls,setControl,effectiveEnv}=require("../lib/feature-controls");
const {createLimiter,readLimits}=require("../lib/catalog-limits");
const {createHealth,flushHealth,readHealth}=require("../lib/catalog-health");
const {createExtensionCollectionHandler}=require("../lib/public-collection-handler");
const {toOverlayItem}=require("../lib/overlay-mapper");
const secret="fixture-only-stage2-postgrest-jwt-not-a-secret";
const base64=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
function token(role,key=secret){
 const data=base64({alg:"HS256",typ:"JWT"})+"."+base64({role,exp:Math.floor(Date.now()/1000)+300});
 return data+"."+createHmac("sha256",key).update(data).digest("base64url");
}
function client(origin,role,key){
 return createClient(origin,token(role,key),{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
  global:{fetch:(input,opts)=>{
   const u=new URL(String(input));
   assert.equal(u.origin,origin);assert.ok(u.pathname.startsWith("/rest/v1/"));
   return fetch(origin+u.pathname.slice(8)+u.search,{...opts,redirect:"error"});
  }}});
}
async function run(){
 const port=Number(process.env.SC_TEST_POSTGREST_PORT);
 assert.ok(Number.isInteger(port)&&port>0&&port<=65535,"Fixture port required");
 const origin="http://127.0.0.1:"+port,db=client(origin,"service_role");
 let ready=false;
 for(let i=0;i<30;i++){
  try{const r=await fetch(origin+"/streamers?select=twitch_user_id&limit=1",{headers:{Authorization:"Bearer "+token("service_role")},signal:AbortSignal.timeout(1000)});if(r.ok){ready=true;break;}}catch{}
  await new Promise(resolve=>setTimeout(resolve,300));
 }
 assert.ok(ready,"PostgREST fixture not ready");
 for(const role of ["anon","authenticated"]){
  const restricted=client(origin,role);
  for(const name of ["streamers","collection_items","sc_catalog_controls","sc_catalog_health","sc_catalog_limits"]){
   const r=await restricted.from(name).select("*").limit(1);
   assert.ok(r.error||!r.data?.length,"Unexpected data: "+role+"/"+name);
  }
  assert.ok((await restricted.rpc("sc_read_catalog_limits")).error,"Unexpected RPC permission");
 }
 assert.ok((await client(origin,"service_role","wrong-fixture-secret").from("streamers").select("twitch_user_id")).error,"Invalid JWT accepted");
 const env={CATALOG_V2_ENABLED:"true",CATALOG_RUNTIME_CONTROLS:"true",CATALOG_DISTRIBUTED_LIMITS:"true",CATALOG_HEALTH_PERSIST:"true",WIKIDATA_ENABLED:"true"};
 const before=await inspectControls(db,env);assert.equal(before.ready,true);assert.equal(before.providers.find(p=>p.name==="catalog_v2").enabled,false);
 const master=await setControl(db,{name:"catalog_v2",enabled:true,revision:before.revision},"900000001",env);assert.equal(master.status,200);
 const wiki=await setControl(db,{name:"wikidata",enabled:true,revision:master.state.revision},"900000001",env);assert.equal(wiki.status,200);
 assert.equal((await setControl(db,{name:"wikidata",enabled:false,revision:before.revision},"900000001",env)).status,409);
 assert.equal((await effectiveEnv(db,env)).WIKIDATA_ENABLED,"true");
 assert.equal((await effectiveEnv(db,env)).OMDB_ENABLED,"false");
 const limits=await readLimits(db,env);assert.ok(limits.ready);
 const limiter=createLimiter(db,env);assert.equal(await limiter.run("igdb_auth",()=>42),42);
 const health=createHealth(env);health.observe("wikidata","ok",7);
 await flushHealth(db,health);
 const report=await readHealth(db,wiki.state,env);assert.equal(report.ready,true);
 assert.equal(report.sources.find(s=>s.source==="wikidata").successes,1);
 const handler=createExtensionCollectionHandler({getSupabase:()=>db,send:(res,status,body)=>({status,body}),method:()=>true,toOverlayItem,setCors:()=>{},checkRateLimit:async()=>true});
 const get=(channel_id,summary)=>handler({method:"GET",query:{channel_id,summary}}, {});
 assert.equal((await get("900000003")).status,403);
 assert.equal((await get("999999999")).status,403);
 const first=await get("900000001");assert.equal(first.status,200);
 const legacy=first.body.games.find(x=>x.title==="Legacy Fixture");assert.equal(legacy.score,"9");assert.equal(legacy.desc,"Legacy comment");assert.equal(legacy.appid,null);
 assert.ok(first.body.games.some(x=>x.title==="Moderator title"));assert.ok(first.body.games.every(x=>!("metadata" in x)&&!("twitch_user_id" in x)));
 assert.ok(!first.body.movies.some(x=>x.title==="Fixture 1"));
 const second=await get("900000002");assert.equal(second.status,200);assert.equal(second.body.movies.length,1000);assert.equal(new Set(second.body.movies.map(x=>x.id)).size,1000);
 assert.deepEqual((await get("900000002","1")).body.counts,{games:1,movies:1000});
 const revoked=await db.rpc("moderator_collection_write",{p_channel_id:"900000001",p_moderator_id:"900000011",p_action:"delete",p_item_id:legacy.id,p_values:{}});
 assert.equal(revoked.error?.code,"42501","Revoked moderator write must fail authorization");
 assert.equal((await get("900000001")).body.games.find(x=>x.id===legacy.id).desc,"Legacy comment");
 console.log("PASS: real PostgREST + Supabase JS: role/JWT rejection, controls CAS, limiter RPC, health, legacy response, 1000 paginated rows, owner scope");
}
run().catch(e=>{console.error(e);process.exitCode=1});
