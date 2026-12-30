"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path"),crypto=require("node:crypto");
const {syncSteamIndex}=require("../scripts/sync-steam-index");
const {parseIndex}=require("../lib/steam-index-format");
const {steamSearch}=require("../lib/catalog-providers");
const {normalize}=require("../search-core");
const env={SC_ALLOW_STEAM_INDEX_SYNC:"yes",SC_STEAM_STORAGE_PERMISSION:"confirmed",STEAM_WEB_API_KEY:"fixture-not-a-key"};
const res=response=>({ok:true,json:async()=>({response})});
const row=(appid,name="Fixture "+appid)=>({appid,name});
async function temp(t){
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),"sc-steam-fixture-"));
 t.after(()=>fs.rm(dir,{recursive:true,force:true}));
 const target=path.join(dir,"index.json");
 await fs.writeFile(target,JSON.stringify([row(1,"Prior artifact")]));
 return {dir,target};
}
test("Steam sync requires separate storage authorization before any network or write",async t=>{
 const {target}=await temp(t);const original=await fs.readFile(target);
 let calls=0;const fetcher=async()=>{calls++;throw Error("unexpected")};
 for(const x of [{}, {...env,SC_STEAM_STORAGE_PERMISSION:""}, {...env,SC_ALLOW_STEAM_INDEX_SYNC:""}])
  await assert.rejects(syncSteamIndex({env:x,target,fetcher}),/NOT_AUTHORIZED/);
 assert.equal(calls,0);assert.deepEqual(await fs.readFile(target),original);
});
test("Steam full synthetic 100,000-entry index validates every cursor, size, hash and lookup",async t=>{
 const {dir,target}=await temp(t);let calls=0,waits=0;
 const fetcher=async u=>{
  const params=JSON.parse(new URL(u).searchParams.get("input_json"));
  assert.equal(new URL(u).hostname,"api.steampowered.com");assert.equal(params.last_appid,calls*1000);assert.equal(params.include_games,true);assert.equal(params.include_dlc,false);
  calls++;const start=params.last_appid+1;return res({apps:Array.from({length:1000},(_,i)=>row(start+i)),have_more_results:calls<100,last_appid:start+999});
 };
 const report=await syncSteamIndex({env,target,fetcher,pause:async()=>{waits++}});
 const raw=await fs.readFile(target,"utf8"),rows=parseIndex(raw);
 assert.equal(calls,100);assert.equal(waits,99);assert.equal(report.pages,100);assert.equal(report.rows,100000);assert.equal(report.skipped,0);assert.equal(report.rawCount,100000);
 assert.equal(report.bytes,Buffer.byteLength(raw));assert.equal(report.sha256,crypto.createHash("sha256").update(raw).digest("hex"));assert.equal(report.complete,true);
 const idx=rows.map(x=>({id:String(x.appid),name:x.name,key:normalize(x.name)}));assert.deepEqual(steamSearch(idx,"steam:100000").map(x=>x.id),["100000"]);
 assert.equal((await fs.stat(target)).mode&0o777,0o600);assert.deepEqual(await fs.readdir(dir),["index.json"]);
});
test("Steam valid unnamed entry is counted and cursor advances across it",async t=>{
 const {target}=await temp(t);let calls=0;
 const report=await syncSteamIndex({env,target,pageSize:2,pause:async()=>{},fetcher:async u=>{
  const cursor=JSON.parse(new URL(u).searchParams.get("input_json")).last_appid;
  assert.equal(cursor,calls===0?0:3);calls++;
  return calls===1?res({apps:[row(2),row(3,"")],have_more_results:true,last_appid:3}):res({apps:[row(4)],have_more_results:false});
 }});
 assert.equal(report.skipped,1);assert.equal(report.rawCount,3);assert.deepEqual(parseIndex(await fs.readFile(target,"utf8")).map(x=>x.appid),[2,4]);
});
test("Steam rejects malformed order, cursor jumps, ambiguous end, partial/empty, rate-limit and caps without replacing prior artifact",async t=>{
 const {dir,target}=await temp(t),original=await fs.readFile(target);
 const first={apps:[row(2),row(3)],have_more_results:true,last_appid:3};
 for(const c of [
  {page:{apps:[row(3),row(2)],have_more_results:false},error:/INVALID_STEAM_ORDER/},
  {page:{apps:[row(2),row(2)],have_more_results:false},error:/INVALID_STEAM_ORDER/},
  {page:{apps:[row(2)],have_more_results:true,last_appid:3},error:/INVALID_STEAM_CURSOR/},
  {page:{apps:[],have_more_results:true,last_appid:3},error:/INVALID_STEAM_CURSOR/},
  {page:{apps:[row(2),row(3)]},error:/STEAM_AMBIGUOUS_TERMINATION/},
  {page:{apps:[],have_more_results:false},error:/STEAM_INDEX_NOT_READY/},
  {page:first,limits:{maxPages:1},error:/STEAM_PAGE_LIMIT/},
  {page:first,limits:{maxRows:1},error:/STEAM_INDEX_LIMIT/},
  {page:first,limits:{maxBytes:8},error:/STEAM_INDEX_LIMIT/},
  {page:first,second:{ok:false,status:429},error:/CATALOG_UPSTREAM_ERROR/}
 ]){
  let calls=0;
  await assert.rejects(syncSteamIndex({env,target,pageSize:2,pause:async()=>{},...c.limits,fetcher:async()=>++calls===1?res(c.page):(c.second||res({apps:[],have_more_results:false}))}),c.error);
  assert.deepEqual(await fs.readFile(target),original);assert.deepEqual(await fs.readdir(dir),["index.json"]);assert.ok(calls<=2);
 }
});
test("Steam index parser rejects incomplete or corrupted artifacts and accepts existing array format",()=>{
 for(const bad of ["[]","{}", "{","[null]",JSON.stringify([row(2),row(1)]),JSON.stringify([row(2),row(2)]),JSON.stringify([row(1,"")]),JSON.stringify([row(4294967296)])])assert.throws(()=>parseIndex(bad),/STEAM_INDEX_NOT_READY/);
 assert.deepEqual(parseIndex(JSON.stringify([row(2),row(4)])),[row(2),row(4)]);
});
