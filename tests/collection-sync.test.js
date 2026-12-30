const test = require("node:test");
const assert = require("node:assert/strict");
const {fetchCollection} = require("../collection-sync");
const url = "https://collection-overlay.vercel.app/api/extension-collection?channel_id=123";
const ok = () => ({ok:true,status:200,json:async()=>({games:[{title:"Game"}],movies:[]})});
const status = s => ({ok:false,status:s});
const immediate = async()=>{};

test("a hung request is cancelled; the second attempt recovers",async()=>{
  let calls=0,retries=0;
  const data=await fetchCollection(url,{timeouts:[10,100],delay:immediate,onRetry:()=>retries++,fetchImpl:async(u,opts)=>{
    assert.equal(u,url);assert.equal(opts.credentials,"omit");assert.equal(opts.mode,"cors");
    if(++calls===1)return new Promise((resolve,reject)=>opts.signal.addEventListener("abort",()=>reject(opts.signal.reason),{once:true}));
    return ok();
  }});
  assert.equal(calls,2);assert.equal(retries,1);assert.equal(data.games[0].title,"Game");
});
test("transient 503 retries; forbidden and rate limited do not",async()=>{
  let calls=0;
  assert.equal((await fetchCollection(url,{delay:immediate,fetchImpl:async()=>++calls===1?status(503):ok()})).games.length,1);
  assert.equal(calls,2);
  for(const s of [403,429,400,404]){
    calls=0;await assert.rejects(fetchCollection(url,{delay:immediate,fetchImpl:async()=>{calls++;return status(s)}}),err=>err.status===s);
    assert.equal(calls,1);
  }
});
test("malformed collection is rejected without pretending it is empty",async()=>{
  await assert.rejects(fetchCollection(url,{delay:immediate,fetchImpl:async()=>({ok:true,status:200,json:async()=>({games:[]})})}),/INVALID_COLLECTION_RESPONSE/);
});
test("switching channels aborts the old request and never retries it",async()=>{
  let calls=0;
  const c=new AbortController();
  const result=fetchCollection(url,{signal:c.signal,delay:immediate,fetchImpl:async(u,opts)=>{calls++;return new Promise((resolve,reject)=>opts.signal.addEventListener("abort",()=>reject(opts.signal.reason),{once:true}))}});
  c.abort(new Error("NEW_CHANNEL"));await assert.rejects(result,/NEW_CHANNEL/);assert.equal(calls,1);
});
test("network retries are bounded, errors remain errors",async()=>{
  let calls=0;
  await assert.rejects(fetchCollection(url,{delay:immediate,fetchImpl:async()=>{calls++;throw Error("NETWORK")}}),/NETWORK/);
  assert.equal(calls,2);
});

test("count-only stats transport accepts counts and older full responses",async()=>{
  const counts={games:20,movies:11};
  const data=await fetchCollection(url,{summary:true,fetchImpl:async()=>({ok:true,json:async()=>({counts})})});
  assert.deepEqual(data.counts,counts);
  const old=await fetchCollection(url,{summary:true,fetchImpl:async()=>ok()});assert.equal(old.games.length,1);
  await assert.rejects(fetchCollection(url,{summary:true,fetchImpl:async()=>({ok:true,json:async()=>({counts:{games:-1,movies:2}})})}),/INVALID_COLLECTION_RESPONSE/);
});
