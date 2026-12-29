const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const server = require("../lib/server");
const owner = server.OWNER_ID;
const friend = "123456789";
const other = "987654321";
const uid = "00000000-0000-0000-0000-000000000001";
const foreignId = "00000000-0000-0000-0000-000000000002";
const secret = "local-collection-test-secret-at-least-32-chars";
process.env.SESSION_SECRET = secret;
const channels = [owner,friend,other].map(twitch_user_id=>({twitch_user_id,account_role:twitch_user_id===owner?"owner":"streamer",access_status:"approved"}));
let rows, sequence;
function reset(){
  rows=[{id:uid,twitch_user_id:friend,item_type:"game",title:"Existing",metadata:{legacy:{score:10}},external_source:"manual"},
        {id:foreignId,twitch_user_id:other,item_type:"game",title:"Other",metadata:{},external_source:"manual"}];sequence=10;
}
const db={
  async rpc(){return {data:true,error:null}},
  from(table){
    const filters=[];let operation="select",values;
    const source=()=>table==="streamers"?channels:rows;
    const query={
      select(){return this},eq(key,value){filters.push([key,value]);return this},order(){return this},limit(){return this},range(from,to){const r=this.run();return Promise.resolve({...r,data:r.data?.slice(from,to+1)})},
      insert(value){operation="insert";values=value;return this},
      update(value){operation="update";values=value;return this},
      delete(){operation="delete";return this},
      then(resolve,reject){return Promise.resolve(this.run()).then(resolve,reject)},
      maybeSingle(){const r=this.run();return Promise.resolve({...r,data:r.data?.[0]||null})},
      single(){return this.maybeSingle()},
      run(){
        const selected=source().filter(x=>filters.every(([k,v])=>x[k]===v));
        if(operation==="insert"){
          if(rows.some(x=>x.twitch_user_id===values.twitch_user_id&&x.item_type===values.item_type&&x.title===values.title))return {data:null,error:{code:"23505"}};
          const x={...values,id:"00000000-0000-0000-0000-"+String(sequence++).padStart(12,"0")};rows.push(x);return {data:[x],error:null};
        }
        if(operation==="update")selected.forEach(x=>Object.assign(x,values));
        if(operation==="delete")rows=rows.filter(x=>!selected.includes(x));
        return {data:selected,error:null};
      }
    };return query;
  }
};
server.getSupabase=()=>db;
const collection=require("../api/collection");
const importer=require("../api/import");
const admin=require("../api/admin");
function signedCookie(sub){
  if(!sub)return "";
  const value=Buffer.from(JSON.stringify({sid:"a".repeat(43),sub,login:"tester",exp:Math.floor(Date.now()/1000)+60})).toString("base64url");
  return "__Host-sc_session="+value+"."+crypto.createHmac("sha256",secret).update(value).digest("base64url");
}
async function request(handler,method,sub,target,body,id,origin="https://sc.example"){
  const req={method,query:{...(target===undefined?{}:{collection_for:target}),...(id?{id}:{})},body,headers:{cookie:signedCookie(sub),origin,host:"sc.example"}};
  const res={code:200,status(c){this.code=c;return this},setHeader(){return this},end(b){this.body=JSON.parse(b);return this}};
  await handler(req,res);return res;
}
test("owner can list, add, update and delete only within explicitly selected channel",async()=>{
  reset();
  let r=await request(collection,"GET",owner,friend);
  assert.equal(r.code,200);assert.deepEqual(r.body.items.map(x=>x.id),[uid]);
  r=await request(collection,"POST",owner,friend,{title:"New",item_type:"movie",twitch_user_id:other});
  assert.equal(r.code,201);assert.equal(r.body.item.twitch_user_id,friend);
  const added=r.body.item.id;
  r=await request(collection,"POST",owner,friend,{title:"New",item_type:"movie"});
  assert.equal(r.code,409);
  r=await request(collection,"PUT",owner,friend,{title:"Renamed"},added);
  assert.equal(r.code,200);assert.equal(r.body.item.title,"Renamed");
  r=await request(collection,"DELETE",owner,friend,{},foreignId);
  assert.equal(r.code,404);assert.ok(rows.some(x=>x.id===foreignId));
  r=await request(collection,"PUT",owner,friend,{title:"Tamper"},foreignId);
  assert.equal(r.code,404);assert.equal(rows.find(x=>x.id===foreignId).title,"Other");
  r=await request(collection,"DELETE",owner,friend,{},added);
  assert.equal(r.code,200);assert.ok(!rows.some(x=>x.id===added));
});
test("approved creator cannot impersonate owner via explicit target on any CRUD method or import",async()=>{
  reset();
  for(const method of ["GET","POST","PUT","DELETE"]){
    const r=await request(collection,method,friend,other,{title:"Bad",item_type:"game"},foreignId);
    assert.equal(r.code,403);assert.equal(r.body.error,"OWNER_ONLY");
  }
  assert.equal((await request(importer,"POST",friend,other,{text:"game: Unauthorized"})).code,403);
  assert.equal((await request(collection,"POST",null,friend,{title:"Bad",item_type:"game"})).code,401);
  assert.equal((await request(collection,"POST",owner,friend,{title:"Bad",item_type:"game"},null,"https://evil.example")).code,403);
  assert.equal(rows.length,2);
});
test("ordinary creator still writes only their own collection and cannot delete foreign entries",async()=>{
  reset();
  const r=await request(collection,"POST",friend,undefined,{title:"Self",item_type:"game",twitch_user_id:other});
  assert.equal(r.code,201);assert.equal(r.body.item.twitch_user_id,friend);
  assert.equal((await request(collection,"DELETE",friend,undefined,{},foreignId)).code,404);
});
test("unknown and malformed explicit targets fail without collection writes",async()=>{
  reset();
  for(const [target,code] of [["123",404],[["123","456"],400],["",400],["not-a-user",400]]){
    assert.equal((await request(collection,"POST",owner,target,{title:"No",item_type:"game"})).code,code);
  }
  assert.equal(rows.length,2);
});
test("legacy admin edit uses scoped CRUD and detaches old identity when type changes",async()=>{
  reset();Object.assign(rows[0],{external_source:"rawg",external_id:"42"});
  const r=await request(admin,"POST",owner,undefined,{action:"update_collection_item",twitch_user_id:friend,item_id:uid,item_type:"movie"});
  assert.equal(r.code,200);assert.equal(r.body.item.external_source,"manual");assert.equal(r.body.item.external_id,null);
});
test("owner import adds to selected channel, reimport skips duplicates, preserves other channels",async()=>{
  reset();
  const oldFetch=global.fetch, oldKey=process.env.RAWG_API_KEY;
  process.env.RAWG_API_KEY="test";
  global.fetch=async()=>({ok:true,json:async()=>({results:[{name:"New Game",id:12,genres:[]}]})});
  try{
    const body={text:"game: New Game",format:"txt"};
    let r=await request(importer,"POST",owner,friend,body);
    assert.equal(r.code,200);assert.equal(r.body.added,1);
    assert.ok(rows.some(x=>x.title==="New Game"&&x.twitch_user_id===friend));
    const newEntry=rows.find(x=>x.title==="New Game");newEntry.personal_rating=9;newEntry.personal_comment="Keep this review";
    r=await request(importer,"POST",owner,friend,body);
    assert.equal(r.body.skipped,1);assert.equal(newEntry.personal_rating,9);assert.equal(newEntry.personal_comment,"Keep this review");assert.equal(rows.filter(x=>x.title==="New Game").length,1);
    assert.ok(!rows.some(x=>x.twitch_user_id===owner));assert.equal(rows.find(x=>x.id===foreignId).title,"Other");
  }finally{global.fetch=oldFetch;if(oldKey===undefined)delete process.env.RAWG_API_KEY;else process.env.RAWG_API_KEY=oldKey}
});

test("owner may rate and comment on their own or another selected collection; existing catalog metadata stays intact",async()=>{
  reset();
  let r=await request(collection,"PUT",owner,friend,{personal_rating:9,personal_comment:"  Great stream  "},uid);
  assert.equal(r.code,200);assert.equal(r.body.item.personal_rating,9);assert.equal(r.body.item.personal_comment,"Great stream");assert.deepEqual(r.body.item.metadata,{legacy:{score:10}});
  r=await request(collection,"POST",owner,owner,{title:"Owner review",item_type:"movie",personal_rating:7,personal_comment:"Own channel"});
  assert.equal(r.code,201);assert.equal(r.body.item.twitch_user_id,owner);assert.equal(r.body.item.personal_rating,7);
  r=await request(collection,"PUT",owner,friend,{personal_rating:null,personal_comment:null},uid);
  assert.equal(r.code,200);assert.equal(r.body.item.personal_rating,null);assert.equal(r.body.item.personal_comment,null);
});
test("personal review mutation is validated and isolated from foreign channels",async()=>{
  reset();
  for(const payload of [{personal_rating:0},{personal_rating:11},{personal_rating:"8"},{personal_comment:"a".repeat(1001)},{personal_comment:123}]){
    const r=await request(collection,"PUT",friend,undefined,payload,uid);assert.equal(r.code,400);
  }
  assert.equal((await request(collection,"PUT",friend,undefined,{personal_rating:8,personal_comment:"Forbidden"},foreignId)).code,404);
  assert.equal((await request(collection,"PUT",friend,other,{personal_rating:8},foreignId)).code,403);
  const own=await request(collection,"PUT",friend,undefined,{personal_rating:8,personal_comment:"My review"},uid);
  assert.equal(own.code,200);assert.equal(own.body.item.personal_rating,8);assert.equal(rows.find(x=>x.id===foreignId).personal_rating,undefined);
  const noReview=await request(collection,"POST",friend,undefined,{title:"Catalog",item_type:"game",metadata:{rating:4.8,overview:"not personal"}});
  assert.equal(noReview.code,201);assert.equal(noReview.body.item.personal_rating,null);assert.equal(noReview.body.item.personal_comment,null);
});

test("review author is server-derived, client cannot impersonate, unrelated edits preserve it",async()=>{
 reset();let r=await request(collection,"PUT",friend,undefined,{personal_comment:"A review",personal_comment_author:"forged"},uid);assert.equal(r.code,200);assert.equal(r.body.item.personal_comment_author,"tester");
 r=await request(collection,"PUT",friend,undefined,{title:"New title",personal_comment:"A review",personal_comment_author:"evil"},uid);assert.equal(r.code,200);assert.equal(r.body.item.personal_comment_author,"tester");
 r=await request(collection,"PUT",friend,undefined,{personal_comment:null},uid);assert.equal(r.code,200);assert.equal(r.body.item.personal_comment_author,null);
});

test("selected game/movie catalog resolves cross-type ambiguity while preserving explicit types and reviews",async()=>{
 reset();
 const {run}=require("../bulk-import"),oldFetch=global.fetch,rawg=process.env.RAWG_API_KEY,tmdb=process.env.TMDB_API_KEY;
 process.env.RAWG_API_KEY="test";process.env.TMDB_API_KEY="test";
 const urls=[];
 global.fetch=async input=>{
   const u=new URL(input),game=u.hostname==="api.rawg.io",title=u.searchParams.get(game?"search":"query");
   urls.push({game,title});
   const data=title==="Unmatched title"?[]:title==="Ambiguous title"?[1,2].map(id=>({title,name:title,id,genres:[]})):[{name:title,title,id:title==="Shared title"?10:11,genres:[]},{name:title+" 2",title:title+" 2",id:12,genres:[]}];
   return {ok:true,json:async()=>({results:data})};
 };
 try{
   const body={text:JSON.stringify(["Shared title","Unmatched title","Ambiguous title",{title:"Explicit Film",item_type:"movie"}]),format:"json",default_type:"game"};
   let r=await request(importer,"POST",owner,friend,body);
   assert.equal(r.code,200);assert.deepEqual([r.body.added,r.body.failed],[2,2]);assert.equal(r.body.results[1].reason,"TITLE_NOT_FOUND");assert.equal(r.body.results[2].reason,"TITLE_AMBIGUOUS");
   assert.deepEqual(urls.map(x=>x.game),[true,true,true,false]);
   const saved=rows.find(x=>x.title==="Shared title");assert.equal(saved.item_type,"game");saved.personal_rating=9;saved.personal_comment="keep";
   r=await request(importer,"POST",owner,friend,body);assert.deepEqual([r.body.added,r.body.skipped,r.body.failed],[0,2,2]);assert.equal(saved.personal_rating,9);assert.equal(saved.personal_comment,"keep");
   r=await request(importer,"POST",owner,friend,{text:"Shared title",format:"txt",default_type:"movie"});assert.equal(r.body.added,1);
   assert.equal(rows.filter(x=>x.title==="Shared title").length,2);
   r=await request(importer,"POST",owner,friend,{text:"X",default_type:"invalid"});assert.equal(r.code,400);
 }finally{
   global.fetch=oldFetch;
   if(rawg===undefined)delete process.env.RAWG_API_KEY;else process.env.RAWG_API_KEY=rawg;
   if(tmdb===undefined)delete process.env.TMDB_API_KEY;else process.env.TMDB_API_KEY=tmdb;
 }
});

test("selected game aliases resolve to exact catalog identities, preserve reviews, and do not accept a wrong edition",async()=>{
 reset();
 const oldFetch=global.fetch,rawg=process.env.RAWG_API_KEY;
 process.env.RAWG_API_KEY="test";
 rows.push({id:"00000000-0000-0000-0000-000000000100",twitch_user_id:friend,item_type:"game",title:"GTA 5",external_source:"manual",external_id:null,personal_rating:10,personal_comment:"keep",metadata:{}});
 const seen=[];
 global.fetch=async input=>{
   const u=new URL(input),query=u.searchParams.get("search");seen.push(query);
   const titles={"Grand Theft Auto V":[{name:"Grand Theft Auto V",id:300},{name:"Grand Theft Auto VI",id:301}],"Outlast":[{name:"Outlast 2",id:400}],"Red Dead Redemption 2":[{name:"Red Dead Redemption 2",id:500},{name:"Red Dead Redemption II",id:501}]};
   return {ok:true,json:async()=>({results:titles[query]||[]})};
 };
 try{
   const body={text:"GTA 5\noutlast 1\nRed Dead Redemption II\nРУТИНА",format:"txt",default_type:"game"};
   let r=await request(importer,"POST",owner,friend,body);
   assert.equal(r.code,200);assert.deepEqual([r.body.added,r.body.updated,r.body.failed],[0,1,3]);
   assert.deepEqual(seen,["Grand Theft Auto V","Outlast","Red Dead Redemption 2","РУТИНА"]);
   assert.equal(r.body.results[1].reason,"TITLE_NOT_FOUND");
   assert.equal(r.body.results[2].reason,"TITLE_AMBIGUOUS");
   assert.equal(r.body.results[3].query,"Routine");assert.equal(r.body.results[3].item_type,"game");
   const existing=rows.find(x=>x.title==="GTA 5");assert.equal(existing.external_id,"300");assert.equal(existing.personal_rating,10);assert.equal(existing.personal_comment,"keep");
   r=await request(importer,"POST",owner,friend,body);assert.deepEqual([r.body.added,r.body.updated,r.body.skipped,r.body.failed],[0,0,1,3]);
   assert.equal(rows.filter(x=>x.external_id==="300").length,1);
 }finally{global.fetch=oldFetch;if(rawg===undefined)delete process.env.RAWG_API_KEY;else process.env.RAWG_API_KEY=rawg}
});

