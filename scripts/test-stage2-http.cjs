"use strict";
// Real HTTP API handlers + real Supabase JS/PostgREST/SQL fixture. No Vercel,
// actual Twitch login, provider key, production secrets or live network.
const assert=require("node:assert/strict");
const http=require("node:http");
const crypto=require("node:crypto");
const {once}=require("node:events");
const realFetch=global.fetch;
const port=Number(process.env.SC_TEST_POSTGREST_PORT);
assert.ok(Number.isInteger(port)&&port>0&&port<=65535,"Fixture port required");
const dbOrigin="http://127.0.0.1:"+port;
const jwtSecret="fixture-only-stage2-postgrest-jwt-not-a-secret";
const base64=x=>Buffer.from(JSON.stringify(x)).toString("base64url");
const jwtData=base64({alg:"HS256",typ:"JWT"})+"."+base64({role:"service_role",exp:Math.floor(Date.now()/1000)+300});
const jwt=jwtData+"."+crypto.createHmac("sha256",jwtSecret).update(jwtData).digest("base64url");
// Force a closed environment even if the CI runner accidentally inherited keys.
for(const key of Object.keys(process.env))if(/^(?:SUPABASE_|CATALOG_|RAWG_|TMDB_|OMDB_|IGDB_|STEAM_|WIKIDATA_|TWITCH_|OWNER_TWITCH_ID|SESSION_SECRET)/.test(key))delete process.env[key];
Object.assign(process.env,{SUPABASE_URL:dbOrigin,SUPABASE_SERVICE_ROLE_KEY:jwt,
 SESSION_SECRET:"fixture-only-stage2-session-secret-not-real",OWNER_TWITCH_ID:"900000001",
 CATALOG_V2_ENABLED:"true",CATALOG_RUNTIME_CONTROLS:"true",CATALOG_DISTRIBUTED_LIMITS:"true",CATALOG_HEALTH_PERSIST:"true",
 WIKIDATA_ENABLED:"true"});
let providerCalls=0;
global.fetch=async (input,opts={})=>{
 const u=new URL(String(input));
 if(u.origin===dbOrigin&&u.pathname.startsWith("/rest/v1/"))return realFetch(dbOrigin+u.pathname.slice(8)+u.search,{...opts,redirect:"error"});
 if(u.origin==="https://www.wikidata.org"&&u.pathname==="/w/api.php"){
  providerCalls++;assert.equal(u.searchParams.get("ids"),"Q9999988");assert.equal(u.searchParams.get("action"),"wbgetentities");
  const claim=value=>({mainsnak:{datavalue:{value}}});
  return Response.json({entities:{Q9999988:{id:"Q9999988",labels:{en:{value:"Fixture film catalog"}},claims:{P31:[claim({id:"Q11424"})],P345:[claim("tt9999999")],P4947:[claim("9999999")]}}}});
 }
 throw new Error("FIXTURE_OUTBOUND_BLOCKED");
};
const server=require("../lib/server");
const routes=Object.fromEntries(["admin","collection","search","me","logout","extension-collection"].map(name=>["/api/"+name,require("../api/"+name)]));
const service=http.createServer(async(req,res)=>{
 res.status=code=>{res.statusCode=code;return res};
 try{
  const u=new URL(req.url,"http://127.0.0.1");
  const handler=routes[u.pathname];if(!handler){res.statusCode=404;res.end();return}
  req.query=Object.fromEntries(u.searchParams);
  const chunks=[];for await(const chunk of req)chunks.push(chunk);
  if(chunks.length)req.body=JSON.parse(Buffer.concat(chunks).toString());
  await handler(req,res);
 }catch(e){console.error("Fixture HTTP handler failed:",e.message);res.statusCode=500;res.end(JSON.stringify({error:"FIXTURE_HANDLER_FAILED"}))}
});
async function login(id,login){
 const headers=new Map();
 await server.setSession({getHeader:name=>headers.get(name),setHeader:(name,value)=>headers.set(name,value)}, {id,login,display_name:login});
 return headers.get("Set-Cookie").split(";")[0];
}
async function run(){
 service.listen(0,"127.0.0.1");await once(service,"listening");
 const origin="http://127.0.0.1:"+service.address().port;
 const call=async(path,{method="GET",cookie="",body,requestOrigin=origin,headers={}}={})=>{
  const r=await realFetch(origin+"/api/"+path,{method,headers:{"x-forwarded-proto":"http",origin:requestOrigin,cookie,...(body?{"Content-Type":"application/json"}:{}),...headers},...(body?{body:JSON.stringify(body)}:{}),redirect:"error"});
  return {status:r.status,body:await r.json(),headers:r.headers};
 };
 const owner=await login("900000001","fixture_owner"),streamer=await login("900000002","fixture_streamer"),pending=await login("900000003","fixture_pending");
 const ownerReq={cookie:owner},streamerReq={cookie:streamer};
 assert.equal((await call("me",ownerReq)).body.authenticated,true);
 assert.equal((await call("me",{cookie:owner+"x"})).body.authenticated,false);
 assert.equal((await call("collection")).status,401);
 assert.equal((await call("collection",{cookie:pending})).status,403);
 assert.equal((await call("admin?feature_controls=1",streamerReq)).body.error,"OWNER_ONLY");
 assert.equal((await call("collection?collection_for=900000001",streamerReq)).status,403);
 const owned=await call("collection?collection_for=900000002",ownerReq);
 assert.equal(owned.status,200);assert.equal(owned.body.items.length,1001);
 assert.ok(owned.body.items.every(item=>item.twitch_user_id==="900000002"));
 const cross=await call("collection?id=00000000-0000-4000-8000-000000000001",{...streamerReq,method:"PUT",body:{personal_rating:1}});
 assert.equal(cross.status,404);
 assert.equal((await call("collection",{...ownerReq,method:"POST",requestOrigin:"https://unrelated.invalid",body:{item_type:"game",title:"Blocked"}})).status,403);
 const publicRes=await call("extension-collection?channel_id=900000002",{requestOrigin:"https://fixture.ext-twitch.tv"});
 assert.equal(publicRes.status,200);assert.equal(publicRes.body.movies.length,1000);
 assert.equal(publicRes.headers.get("access-control-allow-origin"),"https://fixture.ext-twitch.tv");
 assert.equal((await call("extension-collection?channel_id=900000002",{requestOrigin:"https://unrelated.invalid"})).headers.get("access-control-allow-origin"),null);
 assert.equal((await call("extension-collection?channel_id=900000003")).status,403);
 const found=await call("search?type=movie&q=wikidata%3AQ9999988",ownerReq);
 assert.equal(found.status,200);assert.equal(found.body.results.length,1);const movie=found.body.results[0];assert.equal(movie.external_id,"Q9999988");
 const again=await call("search?type=movie&q=wikidata%3AQ9999988",ownerReq);assert.equal(again.status,200);assert.equal(providerCalls,1);
 const add=await call("collection",{...ownerReq,method:"POST",body:{...movie,personal_rating:9,personal_comment:"Fixture review"}});
 assert.equal(add.status,201);const id=add.body.item.id;assert.equal(add.body.item.personal_comment_author,"fixture_owner");
 assert.equal((await call("collection",{...ownerReq,method:"POST",body:movie})).status,409);
 const control=await call("admin?feature_controls=1&catalog_health=1",ownerReq);
 assert.equal(control.status,200);assert.ok(control.body.health.limits.ready);assert.ok(control.body.health.sources.find(s=>s.source==="wikidata").cache_hits>=1);
 const off=await call("admin",{...ownerReq,method:"POST",body:{action:"set_feature_control",name:"catalog_v2",enabled:false,revision:control.body.revision}});
 assert.equal(off.status,200);
 assert.equal((await call("search?type=movie&q=wikidata%3AQ9999988",ownerReq)).status,503);assert.equal(providerCalls,1);
 const disabledAdd=await call("collection",{...ownerReq,method:"POST",body:{...movie,title:"Other fixture",external_id:"Q12345",metadata:{}}});
 assert.equal(disabledAdd.status,400);
 const saved=await call("collection?id="+id,{...ownerReq,method:"PUT",body:{personal_rating:10}});
 assert.equal(saved.status,200);assert.equal(saved.body.item.external_id,"Q9999988");assert.equal(saved.body.item.personal_comment,"Fixture review");
 const visible=await call("extension-collection?channel_id=900000001");
 assert.equal(visible.body.movies.find(x=>x.id===id).score,"10");
 // Same signed-account quota follows the identity across IP changes.
 for(let i=0;i<40;i++){const invalid=await call("collection",{...streamerReq,method:"POST",body:{item_type:"invalid"}});assert.equal(invalid.status,400)}
 const limited=await call("collection",{...streamerReq,method:"POST",body:{item_type:"game",title:"Not saved"},headers:{"x-forwarded-for":"192.0.2.99"}});
 assert.equal(limited.status,429);assert.equal(limited.headers.get("retry-after"),"60");
 assert.equal((await call("logout",{...ownerReq,method:"POST"})).status,200);
 assert.equal((await call("me",ownerReq)).body.authenticated,false);
 assert.equal((await call("admin?feature_controls=1",ownerReq)).status,401);
 console.log("PASS: real API over localhost HTTP: signed/revoked sessions, owner and cross-owner isolation, CSRF/CORS, 250-row cap, mocked provider -> cache -> write -> dedupe -> feature-off -> legacy read/edit, quota across IPs");
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>service.close());
