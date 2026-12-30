const {performance}=require("node:perf_hooks"),assert=require("node:assert/strict");
const current=require("../search-core"),baseline=process.argv[2]?require(require("node:path").resolve(process.argv[2])):null;
const games=["Cyberpunk","Grand Theft Auto","Portal","Hollow Knight","Silent Hill","Baldur's Gate","Routine","Elden Ring"];
const rows=Array.from({length:2000},(_,i)=>({title:games[i%games.length]+" "+(i+1),item_type:"game",metadata:{genres:["Adventure","Action"],tags:["atmospheric","exploration"],released:"2025-12-04"}}));
const queries=["киберпанк","gta","portl","silent hill","рутина","elden ring","hollow knight","gta 5"];
const run=search=>{for(const q of queries)search.filterItems(rows,q);const t=performance.now();for(let i=0;i<5;i++)for(const q of queries)search.filterItems(rows,q);return Math.round(performance.now()-t)};
if(baseline)for(const q of queries)assert.deepEqual(current.filterItems(rows,q).map(x=>x.title),baseline.filterItems(rows,q).map(x=>x.title));
const old=baseline?[run(baseline),run(baseline),run(baseline)]:null,now=[run(current),run(current),run(current)];
console.log(JSON.stringify({fixture_items:rows.length,queries_per_run:40,baseline_ms:old,updated_ms:now,offline:true}));
