// Local only: exercises the actual public handler and mapping with mocked DB transport.
// This is not a production Vercel/Supabase capacity benchmark and sends no network traffic.
const {performance}=require('node:perf_hooks'),assert=require('node:assert/strict');
const {createExtensionCollectionHandler}=require('../lib/public-collection-handler'),{toOverlayItem}=require('../lib/overlay-mapper');
const rows=Array.from({length:100},(_,i)=>({id:String(i),item_type:i%2?'game':'movie',title:`Demo ${i}`,personal_rating:8,personal_comment:'Example review',personal_comment_author:'tester',metadata:{genres:['Action'],tags:['test']}}));
const fakeDb={from(table){const r={data:table==='streamers'?{access_status:'approved'}:rows,error:null};return {select(){return this},eq(){return this},order(){return this},maybeSingle:async()=>r,then:(resolve,reject)=>Promise.resolve(r).then(resolve,reject)}}};
const handler=createExtensionCollectionHandler({getSupabase:()=>fakeDb,toOverlayItem,setCors(){},checkRateLimit:async()=>true,method:()=>true,send(res,status,body){res.status=status;res.body=JSON.stringify(body)}});
async function scenario(n){const start=performance.now(),times=[];await Promise.all(Array.from({length:n},async()=>{const t=performance.now(),res={};await handler({method:'GET',query:{channel_id:'123'},headers:{}},res);assert.equal(res.status,200);const j=JSON.parse(res.body);assert.equal(j.games.length+j.movies.length,100);times.push(performance.now()-t)}));times.sort((a,b)=>a-b);return {concurrent:n,items_per_response:100,successful:n,total_ms:Math.round(performance.now()-start),p95_ms:Math.round(times[Math.ceil(n*.95)-1])}}
(async()=>{for(const n of [10,100,1000])console.log(JSON.stringify(await scenario(n)))})().catch(e=>{console.error(e);process.exit(1)});
