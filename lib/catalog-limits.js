// Server-only. Explicitly enabled after reviewing migration and provider budgets.
// Cache hits do not consume permits. Admission failure fails closed for network work.
const {randomUUID}=require("node:crypto");
const SOURCES=new Set(["rawg","tmdb","igdb","igdb_auth","omdb","wikidata"]);
const RPC_TIMEOUT=550;
const err=code=>new Error(code);
async function boundedRpc(db,name,args,timeout=RPC_TIMEOUT){
 const controller=new AbortController();let timer;
 try{
  return await Promise.race([
   db.rpc(name,args).abortSignal(controller.signal),
   new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(err("CATALOG_LIMIT_UNAVAILABLE"))},timeout)})
  ]);
 }finally{clearTimeout(timer)}
}
function retryAfter(value,now=Date.now()){
 if(value==null||value==="")return 30;
 const n=/^\d{1,9}$/.test(value)?Number(value):Math.ceil((Date.parse(value)-now)/1000);
 return Math.max(30,Math.min(3600,Number.isFinite(n)?n:30));
}
function createLimiter(db,env=process.env){
 if(env.CATALOG_DISTRIBUTED_LIMITS!=="true")return null;
 return {async run(source,work,signal){
  if(!SOURCES.has(source)||signal?.aborted)throw err("CATALOG_LIMIT_UNAVAILABLE");
  const token=randomUUID();let accepted;
  try{const r=await boundedRpc(db,"sc_acquire_catalog_slot",{p_source:source,p_token:token});if(!r?.error)accepted=r?.data;}catch(_){}
  if(accepted==="limited")throw err("CATALOG_LIMIT_BUSY");
  if(accepted!=="granted")throw err("CATALOG_LIMIT_UNAVAILABLE");
  let cooldown=0;
  try{
   if(signal?.aborted)throw err("CATALOG_TIMEOUT");
   return await work();
  }catch(e){if(e?.status===429)cooldown=retryAfter(e.retryAfter);throw e;}
  finally{
   // A lost release cannot bypass the limiter; its slot expires after 15s.
   try{await boundedRpc(db,"sc_release_catalog_slot",{p_source:source,p_token:token,p_cooldown:cooldown})}catch(_){}
  }
 }};
}
async function readLimits(db,env=process.env){
 if(env.CATALOG_DISTRIBUTED_LIMITS!=="true")return {enabled:false,ready:false,sources:{}};
 try{
  const {data,error}=await boundedRpc(db,"sc_read_catalog_limits",{},750);
  if(error||!Array.isArray(data)||data.length!==SOURCES.size||new Set(data.map(r=>r?.source)).size!==SOURCES.size)return {enabled:true,ready:false,sources:{}};
  const sources={};
  for(const row of data){
   if(!SOURCES.has(row?.source))throw err("CATALOG_LIMIT_UNAVAILABLE");
   const fields=["window_ms","max_starts","max_inflight","daily_budget","admitted_today","denied_today","cooldown_seconds"];
   if(fields.some(k=>!Number.isSafeInteger(row[k])||row[k]<0))throw err("CATALOG_LIMIT_UNAVAILABLE");
   sources[row.source]=Object.fromEntries(fields.map(k=>[k,row[k]]));
  }
  return {enabled:true,ready:true,sources};
 }catch(_){return {enabled:true,ready:false,sources:{}}}
}
module.exports={createLimiter,readLimits,retryAfter};
