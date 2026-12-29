"use strict";
const {performance}=require("node:perf_hooks");
const assert=require("node:assert/strict");
const {filterItems,normalize}=require("../search-core");
const {lookup,steamSearch}=require("../lib/catalog-providers");
const {readPages}=require("../lib/read-pages");
const percentile=(values,p)=>Math.round([...values].sort((a,b)=>a-b)[Math.min(values.length-1,Math.ceil(values.length*p)-1)]*10)/10;
async function main(){
 const names=["Cyberpunk","Grand Theft Auto","Portal","Hollow Knight","Silent Hill","Baldur's Gate","Routine","Elden Ring"];
 const rows=Array.from({length:10000},(_,i)=>({id:i,title:names[i%names.length]+" "+(i+1),item_type:"game",metadata:{genres:["Adventure","Action"],tags:["exploration"],released:"2025-12-04"}}));
 const queries=["киберпанк","gta","portl","silent hill","рутина","elden ring","hollow knight","gta 5"];
 let start=performance.now();filterItems(rows,queries[0]);const cold=performance.now()-start;
 const times=queries.map(q=>{const t=performance.now();filterItems(rows,q);return performance.now()-t});
 const index=Array.from({length:100000},(_,i)=>({id:String(i+1),name:names[i%8]+" "+(i+1),key:normalize(names[i%8]+" "+(i+1))}));
 start=performance.now();const steam=steamSearch(index,"Routine");const steamMs=performance.now()-start;assert.ok(steam.length<=20);
 let upstream=0;
 const fetch=async()=>{upstream++;await new Promise(r=>setTimeout(r,20));return {ok:true,json:async()=>({results:[{name:"Routine",id:12}]})}};
 start=performance.now();const responses=await Promise.all(Array.from({length:100},()=>lookup("game","routine",{env:{RAWG_API_KEY:"fixture"},fetch})));const parallelMs=performance.now()-start;assert.equal(upstream,1);assert.equal(responses.length,100);
 let pages=0;start=performance.now();const result=await readPages(()=>({range:async(a,b)=>{pages++;return{data:rows.slice(a,b+1)}}}));const pageMs=performance.now()-start;assert.equal(result.data.length,10000);
 console.log(JSON.stringify({offline:true,collection_size:rows.length,cold_search_ms:Math.round(cold),warm_search_p50_ms:percentile(times,.5),warm_search_p95_ms:percentile(times,.95),steam_fixture_size:index.length,steam_search_ms:Math.round(steamMs),concurrent_requests:100,upstream_calls:upstream,parallel_ms:Math.round(parallelMs),read_pages:pages,paging_ms:Math.round(pageMs)},null,2));
}
main().catch(e=>{console.error(e);process.exitCode=1});
