const test=require("node:test"),assert=require("node:assert/strict");
const {evaluateHealth}=require("../lib/catalog-ops");
const {boundedRead}=require("../lib/bounded-db-read");
const now=Date.parse("2026-12-30T12:00:00Z");
test("operational report separates inactive/idle sources from actionable warnings and handles daily budgets",()=>{
 const h={monitoring:true,ready:true,limits:{enabled:true,ready:true,sources:{
  rawg:{daily_budget:100,admitted_today:81,cooldown_seconds:0},tmdb:{daily_budget:100,admitted_today:100,cooldown_seconds:30},igdb_auth:{daily_budget:5,admitted_today:5}
 }},sources:[
  {source:"rawg",active:true,last_at:"2026-12-29",last_outcome:"error",errors:1000},
  {source:"tmdb",active:true,last_at:"2026-12-30T11:58:00Z",last_outcome:"timeout"},
  {source:"igdb",active:true,last_at:"2026-12-30T11:58:00Z",last_outcome:"ok"},
  {source:"steam",active:true,index_ready:false,last_at:null},
  {source:"omdb",active:false,last_at:"2026-12-30T11:58:00Z",last_outcome:"error"},
  {source:"private-token",active:true,last_outcome:"error"}
 ]};
 assert.deepEqual(evaluateHealth(h,now),[
  {code:"DAILY_BUDGET_NEAR",severity:"info",source:"rawg"},
  {code:"NO_RECENT_OBSERVATION",severity:"info",source:"rawg"},
  {code:"PROVIDER_COOLDOWN",severity:"warning",source:"tmdb"},
  {code:"DAILY_BUDGET_EXHAUSTED",severity:"warning",source:"tmdb"},
  {code:"RECENT_PROVIDER_FAILURE",severity:"warning",source:"tmdb"},
  {code:"DAILY_BUDGET_EXHAUSTED",severity:"warning",source:"igdb_auth"},
  {code:"STEAM_INDEX_NOT_READY",severity:"warning",source:"steam"},
  {code:"NO_RECENT_OBSERVATION",severity:"info",source:"steam"}
 ]);
 assert.deepEqual(evaluateHealth({monitoring:false,limits:{enabled:true,ready:false}}).map(a=>a.code),["MONITORING_DISABLED","DISTRIBUTED_LIMITS_UNAVAILABLE"]);
});
test("read timeout cancels even a hanging client that ignores AbortSignal",async()=>{
 let signal;
 await assert.rejects(boundedRead(()=>({abortSignal(s){signal=s;return new Promise(()=>{})}}),20),/DATABASE_READ_TIMEOUT/);
 assert.equal(signal.aborted,true);
 assert.equal(await boundedRead(()=>Promise.resolve(42),20),42);
});
