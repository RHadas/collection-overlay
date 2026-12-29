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
      select(){return this},eq(key,value){filters.push([key,value]);return this},order(){return this},limit(){return this},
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
  const value=Buffer.from(JSON.stringify({sub,exp:Math.floor(Date.now()/1000)+60})).toString("base64url");
  return "sc_session="+value+"."+crypto.createHmac("sha256",secret).update(value).digest("base64url");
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
    r=await request(importer,"POST",owner,friend,body);
    assert.equal(r.body.skipped,1);assert.equal(rows.filter(x=>x.title==="New Game").length,1);
    assert.ok(!rows.some(x=>x.twitch_user_id===owner));assert.equal(rows.find(x=>x.id===foreignId).title,"Other");
  }finally{global.fetch=oldFetch;if(oldKey===undefined)delete process.env.RAWG_API_KEY;else process.env.RAWG_API_KEY=oldKey}
});
