const test=require("node:test"),assert=require("node:assert/strict"),crypto=require("node:crypto");
const server=require("../lib/server"),twitch=require("../lib/twitch-moderators");
const CHANNEL="101",OTHER="102",MOD="200",BAD="201",OWNER=server.OWNER_ID,ITEM="00000000-0000-0000-0000-000000000001",FOREIGN="00000000-0000-0000-0000-000000000002";
process.env.SESSION_SECRET="moderator-test-session-secret-32-characters";
let grants,channels,rows,live,available,consent,operations,registrationWrites;
function reset(){
 grants=[{channel_id:CHANNEL,moderator_id:MOD,twitch_login:"realmod",display_name:"Mod"}];
 channels=[{twitch_user_id:CHANNEL,access_status:"approved",account_role:"streamer",display_name:"Channel"},{twitch_user_id:OTHER,access_status:"approved",account_role:"streamer"},{twitch_user_id:OWNER,access_status:"approved",account_role:"owner"}];
 rows=[{id:ITEM,twitch_user_id:CHANNEL,item_type:"game",title:"Original",metadata:{},external_source:"manual"},{id:FOREIGN,twitch_user_id:OTHER,item_type:"game",title:"Foreign",metadata:{},external_source:"manual"}];live=true;available=true;consent=true;operations=[];registrationWrites=0;
}
const db={
 async rpc(name,p){
  if(["consume_api_rate_limit","sc_session_active","sc_session_open","sc_session_revoke"].includes(name))return {data:true,error:null};
  assert.equal(name,"moderator_collection_write");
  operations.push(p);
  if(!grants.some(g=>g.channel_id===p.p_channel_id&&g.moderator_id===p.p_moderator_id)||!channels.some(c=>c.twitch_user_id===p.p_channel_id&&c.access_status==="approved"))return {data:null,error:{code:"42501"}};
  if(p.p_action==="insert"){const x={...p.p_values,twitch_user_id:p.p_channel_id,id:"00000000-0000-0000-0000-000000000003"};rows.push(x);return {data:x,error:null}}
  const x=rows.find(x=>x.id===p.p_item_id&&x.twitch_user_id===p.p_channel_id);
  if(!x)return {data:null,error:null};
  if(p.p_action==="delete")rows=rows.filter(y=>y!==x);else Object.assign(x,p.p_values);
  return {data:x,error:null};
 },
 from(table){
  const filters=[];let op="select",values,columns;
  function source(){return table==="collection_moderators"?grants:table==="streamers"?channels:table==="collection_items"?rows:[]}
  const chain={
   select(c){columns=c;return this},eq(k,v){filters.push([k,v]);return this},order(){return this},limit(){return this},range(from,to){const r=this.run();return Promise.resolve({...r,data:r.data?.slice(from,to+1)})},
   upsert(v){op="upsert";values=v;return this},insert(v){if(table!=="collection_items")registrationWrites++;op="insert";values=v;return this},update(v){op="update";values=v;return this},delete(){op="delete";return this},
   run(){
    let result=source().filter(x=>filters.every(([k,v])=>x[k]===v));
    if(op==="upsert"){const existing=grants.find(g=>g.channel_id===values.channel_id&&g.moderator_id===values.moderator_id);if(existing)Object.assign(existing,values);else grants.push(values);result=[values];}
    if(op==="delete"){assert.equal(table,"collection_moderators");grants=grants.filter(x=>!result.includes(x));}
    if(columns?.includes("streamers!"))result=result.map(x=>({...x,streamers:channels.find(c=>c.twitch_user_id===x.channel_id)}));
    return {data:result,error:null};
   },
   then(resolve,reject){return Promise.resolve(this.run()).then(resolve,reject)},maybeSingle(){const r=this.run();return Promise.resolve({...r,data:r.data[0]||null})},single(){return this.maybeSingle()}
  };return chain;
 }
};
server.getSupabase=()=>db;
twitch.resolveModeratorLogin=async login=>{if(login==="realmod")return {id:MOD,login,display_name:"Mod"};if(login==="other")return {id:BAD,login,display_name:"Other"};throw new Error("TWITCH_USER_NOT_FOUND")};
twitch.moderatedChannels=async (id,wanted)=>{
 if(!available)throw new Error("TWITCH_VERIFICATION_UNAVAILABLE");
 if(!consent)throw new Error("MODERATOR_LOGIN_REQUIRED");
 return new Set(id===MOD&&live?wanted.filter(x=>x===CHANNEL):[]);
};
const team=require("../api/moderators"),collection=require("../api/collection"),search=require("../api/search"),importer=require("../api/import"),admin=require("../api/admin"),me=require("../api/me"),authStart=require("../api/auth-twitch"),authCallback=require("../api/auth-callback");
function cookie(id){
 if(!id)return "";const v=Buffer.from(JSON.stringify({sid:"a".repeat(43),sub:id,login:"tester",exp:Math.floor(Date.now()/1000)+3600})).toString("base64url");
 return "__Host-sc_session="+v+"."+crypto.createHmac("sha256",process.env.SESSION_SECRET).update(v).digest("base64url");
}
function response(){return {code:200,headers:{},status(c){this.code=c;return this},setHeader(k,v){this.headers[k]=v;return this},getHeader(k){return this.headers[k]},end(v){this.body=v?JSON.parse(v):null;return this},redirect(url){this.code=302;this.location=url;return this}}}
async function request(handler,method,actor,query={},body={},origin="https://sc.example"){
 const req={method,query,body,headers:{cookie:cookie(actor),origin,host:"sc.example"}},res=response();
 await handler(req,res);return res;
}
test("owner of channel grants only a confirmed Twitch moderator, never another channel",async()=>{
 reset();grants=[];
 let r=await request(team,"POST",CHANNEL,{}, {login:"other"});assert.equal(r.code,403);assert.equal(grants.length,0);
 r=await request(team,"POST",CHANNEL,{}, {login:"realmod",channel_id:OTHER});assert.equal(r.code,200);assert.equal(grants[0].channel_id,CHANNEL);
 r=await request(team,"POST",OTHER,{}, {login:"realmod"});assert.equal(r.code,403);
 assert.equal((await request(team,"POST",MOD,{},{login:"realmod"})).code,403);
 assert.equal((await request(team,"POST",CHANNEL,{},{login:"realmod"},"https://evil.example")).code,403);
 assert.equal((await request(team,"GET",CHANNEL)).body.moderators.length,1);
 assert.equal((await request(team,"GET",OTHER)).body.moderators.length,0);
});
test("no grant until moderator has authorized Twitch readonly scope",async()=>{
 reset();grants=[];consent=false;
 const r=await request(team,"POST",CHANNEL,{}, {login:"realmod"});assert.equal(r.code,403);assert.equal(r.body.error,"MODERATOR_LOGIN_REQUIRED");assert.equal(grants.length,0);
});
test("moderator without streamer registration can CRUD assigned collection, not other channels",async()=>{
 reset();const target={moderator_for:CHANNEL};
 let r=await request(collection,"GET",MOD,target);assert.equal(r.code,200);assert.deepEqual(r.body.items.map(x=>x.id),[ITEM]);
 r=await request(collection,"POST",MOD,target,{title:"New",item_type:"movie",twitch_user_id:OTHER});assert.equal(r.code,201);assert.equal(r.body.item.twitch_user_id,CHANNEL);
 const added=r.body.item.id;
 r=await request(collection,"PUT",MOD,{...target,id:added},{title:"Updated"});assert.equal(r.code,200);assert.equal(r.body.item.title,"Updated");
 r=await request(collection,"DELETE",MOD,{...target,id:FOREIGN});assert.equal(r.code,404);
 r=await request(collection,"DELETE",MOD,{...target,id:added});assert.equal(r.code,200);
 assert.equal(rows.find(x=>x.id===FOREIGN).title,"Foreign");
 assert.ok(operations.every(p=>p.p_moderator_id===MOD&&p.p_channel_id===CHANNEL));
 for(const query of [{moderator_for:OTHER},{collection_for:CHANNEL},{}])assert.equal((await request(collection,"GET",MOD,query)).code,403);
 assert.equal((await request(collection,"GET",MOD,{...target,collection_for:CHANNEL})).code,400);
 assert.equal((await request(collection,"GET",null,target)).code,401);
 assert.equal((await request(admin,"GET",MOD)).code,403);
});
test("local revocation, Twitch role removal, channel suspension and verification outages fail closed",async()=>{
 reset();const q={moderator_for:CHANNEL};
 for(const method of ["GET","POST","PUT","DELETE"]){
  live=false;assert.equal((await request(collection,method,MOD,q,{title:"No",item_type:"game",id:ITEM})).code,403);
 }
 live=true;available=false;assert.equal((await request(collection,"GET",MOD,q)).code,503);
 available=true;channels[0].access_status="suspended";assert.equal((await request(collection,"GET",MOD,q)).code,403);
 channels[0].access_status="approved";assert.equal((await request(team,"DELETE",OTHER,{moderator_id:MOD})).code,200);assert.equal(grants.length,1);
 assert.equal((await request(team,"DELETE",CHANNEL,{moderator_id:MOD})).code,200);assert.equal(grants.length,0);
 assert.equal((await request(collection,"GET",MOD,q)).code,403);
 assert.equal(operations.length,0);
});
test("me lists granted and still-moderated channels without creating own streamer account",async()=>{
 reset();let r=await request(me,"GET",MOD);assert.equal(r.body.streamer,null);assert.deepEqual(r.body.moderator_channels.map(x=>x.twitch_user_id),[CHANNEL]);
 live=false;r=await request(me,"GET",MOD);assert.deepEqual(r.body.moderator_channels,[]);assert.equal(registrationWrites,0);
});
test("moderator uses scoped catalog search and import, with live recheck before import writes",async()=>{
 reset();const prev=global.fetch;process.env.RAWG_API_KEY="test";
 global.fetch=async()=>({ok:true,json:async()=>({results:[{name:"New Game",id:12,genres:[]}]})});
 try{
  let r=await request(search,"GET",MOD,{moderator_for:CHANNEL,q:"New",type:"game"});assert.equal(r.code,200);assert.equal(r.body.results[0].title,"New Game");
  r=await request(importer,"POST",MOD,{moderator_for:CHANNEL},{text:"game: New Game",format:"txt"});assert.equal(r.code,200);assert.equal(r.body.added,1);
  assert.ok(rows.some(x=>x.title==="New Game"&&x.twitch_user_id===CHANNEL));
  global.fetch=async()=>{live=false;return {ok:true,json:async()=>({results:[{name:"No",id:13,genres:[]}]})}};
  r=await request(importer,"POST",MOD,{moderator_for:CHANNEL},{text:"game: No",format:"txt"});assert.equal(r.code,403);assert.ok(!rows.some(x=>x.title==="No"));
 }finally{global.fetch=prev}
});
test("moderator OAuth requests only readonly scope and never creates connection application",async()=>{
 reset();process.env.TWITCH_CLIENT_ID="test";process.env.TWITCH_CLIENT_SECRET="test";process.env.TWITCH_REDIRECT_URI="https://sc.example/api/auth-callback";
 const started=await request(authStart,"GET",null,{mode:"moderator"});
 const authURL=new URL(started.headers.Location);assert.equal(authURL.searchParams.get("scope"),"user:read:moderated_channels");
 const state=authURL.searchParams.get("state");
 const oldFetch=global.fetch;global.fetch=async url=>({ok:true,json:async()=>String(url).includes("oauth2/token")?{access_token:"test",scope:["user:read:moderated_channels"]}:{data:[{id:MOD,login:"realmod",display_name:"Mod"}]}});
 try{
  const req={method:"GET",query:{state,code:"test"},headers:{host:"sc.example",cookie:"__Host-sc_oauth_state="+state+"; __Host-sc_oauth_mode=moderator"}},res=response();
  await authCallback(req,res);assert.equal(res.location,"/creator.html?mode=moderator");assert.equal(registrationWrites,0);assert.ok(res.headers["Set-Cookie"].some(x=>x.startsWith("__Host-sc_session=")));
 }finally{global.fetch=oldFetch}
});

test("moderator can author and clear a personal review only in the granted channel",async()=>{
 reset();const q={moderator_for:CHANNEL};
 let r=await request(collection,"PUT",MOD,{...q,id:ITEM},{personal_rating:6,personal_comment:"Moderator review"});
 assert.equal(r.code,200);assert.equal(r.body.item.personal_rating,6);assert.equal(operations.at(-1).p_values.personal_comment,"Moderator review");
 r=await request(collection,"PUT",MOD,{...q,id:FOREIGN},{personal_rating:10});assert.equal(r.code,404);
 assert.equal(rows.find(x=>x.id===FOREIGN).personal_rating,undefined);
 r=await request(collection,"PUT",MOD,{...q,id:ITEM},{personal_rating:null,personal_comment:null});assert.equal(r.code,200);assert.equal(r.body.item.personal_rating,null);assert.equal(r.body.item.personal_comment,null);
 live=false;r=await request(collection,"PUT",MOD,{...q,id:ITEM},{personal_rating:8});assert.equal(r.code,403);
});
test("master can revoke a selected channel moderator, never grant on behalf of another streamer",async()=>{
 reset();
 assert.equal((await request(admin,"POST",MOD,{},{action:"revoke_moderator",twitch_user_id:CHANNEL,moderator_id:MOD})).code,403);
 assert.equal((await request(admin,"POST",OWNER,{},{action:"revoke_moderator",twitch_user_id:OTHER,moderator_id:MOD})).code,200);
 assert.equal(grants.length,1);
 assert.equal((await request(admin,"POST",OWNER,{},{action:"revoke_moderator",twitch_user_id:CHANNEL,moderator_id:MOD},"https://evil.example")).code,403);
 assert.equal(grants.length,1);
 assert.equal((await request(admin,"POST",OWNER,{},{action:"grant_moderator",twitch_user_id:CHANNEL,moderator_id:BAD})).code,400);
 assert.equal((await request(admin,"POST",OWNER,{},{action:"revoke_moderator",twitch_user_id:CHANNEL,moderator_id:MOD})).code,200);
 assert.equal(grants.length,0);
 assert.equal((await request(collection,"PUT",MOD,{moderator_for:CHANNEL,id:ITEM},{personal_rating:8})).code,403);
});
test("catalog endpoint expands Russian aliases for both providers without bypassing collection scope",async()=>{
 reset();const prev=global.fetch;process.env.RAWG_API_KEY="test";process.env.TMDB_API_KEY="test";const calls=[];
 global.fetch=async url=>{
  const u=new URL(url);calls.push(u);
  return {ok:true,json:async()=>({results:u.hostname==="api.rawg.io"?[{id:123,name:"Grand Theft Auto V",genres:[]}]:[{id:321,title:"Матрица",original_title:"The Matrix"}]})};
 };
 try{
  let r=await request(search,"GET",MOD,{moderator_for:CHANNEL,q:"гта 5",type:"game"});assert.equal(r.code,200);assert.equal(calls[0].searchParams.get("search"),"Grand Theft Auto V");
  r=await request(search,"GET",MOD,{moderator_for:CHANNEL,q:"матрица",type:"movie"});assert.equal(r.code,200);assert.equal(calls[1].searchParams.get("query"),"The Matrix");
  r=await request(search,"GET",MOD,{moderator_for:OTHER,q:"гта",type:"game"});assert.equal(r.code,403);assert.equal(calls.length,2);
 }finally{global.fetch=prev}
});

