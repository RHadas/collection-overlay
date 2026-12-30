// Fixed, non-identifying counters only. A single batch per authorized search/import.
// The draft migration is opt-in; disabled or unavailable telemetry never breaks lookup.
const {boundedRead}=require("./bounded-db-read");
const {evaluateHealth}=require("./catalog-ops");
const SOURCES=Object.freeze(["rawg","igdb","steam","tmdb","omdb","wikidata"]);
const OUTCOMES=new Set(["ok","error","timeout","rate_limited","not_ready"]);
function outcome(e){
 if(e?.status===429||["IGDB_BUSY","CATALOG_LIMIT_BUSY","CATALOG_CACHE_BUSY"].includes(e?.message))return "rate_limited";
 if(e?.name==="TimeoutError"||e?.name==="AbortError"||e?.message==="CATALOG_TIMEOUT")return "timeout";
 if(["STEAM_INDEX_NOT_READY","CATALOG_LIMIT_UNAVAILABLE"].includes(e?.message))return "not_ready";
 return "error";
}
function collector(){
 const rows=new Map();
 return {observe(source,result,ms=0){
  if(!SOURCES.includes(source)||(!OUTCOMES.has(result)&&result!=="cache"))return;
  const r=rows.get(source)||{source,attempts:0,successes:0,errors:0,timeouts:0,rate_limited:0,not_ready:0,cache_hits:0,total_ms:0,last_outcome:null,last_at:null};
  if(result==="cache")r.cache_hits++;
  else{
   r.attempts++;r[result==="ok"?"successes":result==="error"?"errors":result==="timeout"?"timeouts":result]++;
   r.total_ms+=Math.max(0,Math.min(6000,Math.round(Number.isFinite(ms)?ms:0)));
   r.last_at=new Date().toISOString();r.last_outcome=result;
  }
  rows.set(source,r);
 }, snapshot(){return [...rows.values()].map(r=>({...r}));}};
}
function createHealth(env=process.env){return env.CATALOG_HEALTH_PERSIST==="true"?collector():null;}
async function flushHealth(db,health){
 const rows=health?.snapshot();if(!rows?.length)return;
 try{
  // Fail open, even if a fixture/client ignores AbortSignal. No retries.
  const controller=new AbortController();let timer;
  try{
   const rpc=db.rpc("sc_record_catalog_health",{observations:rows}).abortSignal(controller.signal);
   await Promise.race([rpc,new Promise(resolve=>{timer=setTimeout(()=>{controller.abort();resolve()},750)})]);
  }finally{clearTimeout(timer)}
 }catch(_){}
}
async function readHealth(db,controls,env=process.env){
 const {enabled,steamIndexReady}=require("./catalog-providers");
 const configured=new Set([...enabled("game",env),...enabled("movie",env)]);
 const byName=new Map(controls.providers.map(p=>[p.name,p]));
 const monitoring=env.CATALOG_HEALTH_PERSIST==="true";
 let ready=false,rows=[];
 const limitsPromise=require("./catalog-limits").readLimits(db,env);
 if(monitoring)try{
  const {data,error}=await boundedRead(()=>db.from("sc_catalog_health").select("source,attempts,successes,errors,timeouts,rate_limited,not_ready,cache_hits,total_ms,last_outcome,last_at"));
  if(!error&&Array.isArray(data)){ready=true;rows=data}
 }catch(_){}
 const limits=await limitsPromise;
 const report={monitoring,ready,limits,sources:SOURCES.map(source=>{
  const p=byName.get(source),available=configured.has(source),active=available&&(!p||p.enabled);
  const r=rows.find(x=>x.source===source);
  const count=k=>Number.isSafeInteger(r?.[k])&&r[k]>=0?r[k]:0;
  const attempts=count("attempts");
  return {source,available,active,index_ready:source==="steam"?steamIndexReady():null,
   attempts,successes:count("successes"),errors:count("errors"),timeouts:count("timeouts"),rate_limited:count("rate_limited"),not_ready:count("not_ready"),cache_hits:count("cache_hits"),
   average_ms:attempts?Math.round(count("total_ms")/attempts):null,
   last_outcome:OUTCOMES.has(r?.last_outcome)?r.last_outcome:null,
   last_at:typeof r?.last_at==="string"&&Number.isFinite(Date.parse(r.last_at))?new Date(r.last_at).toISOString():null};
 })};
 return {...report,alerts:evaluateHealth(report)};
}
module.exports={collector,createHealth,flushHealth,readHealth,outcome};
