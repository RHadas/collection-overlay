// Fixed alert codes only. No raw queries, credentials, personal data or outbound calls.
// Cumulative counters are not an outage signal. Idle or stale sources remain unknown.
const SOURCES=new Set(["rawg","igdb","steam","tmdb","omdb","wikidata"]);
const RECENT=15*60*1000;
function evaluateHealth(h,now=Date.now()){
 const alerts=[];
 const add=(code,severity,source)=>alerts.push({code,severity,...(source?{source}:{})});
 if(!h||typeof h!=="object"){add("REPORT_UNAVAILABLE","warning");return alerts}
 if(h.monitoring!==true)add("MONITORING_DISABLED","info");
 else if(h.ready!==true)add("MONITORING_UNAVAILABLE","warning");
 if(h.limits?.enabled!==true)add("DISTRIBUTED_LIMITS_DISABLED","info");
 else if(h.limits.ready!==true)add("DISTRIBUTED_LIMITS_UNAVAILABLE","warning");
 for(const s of Array.isArray(h.sources)?h.sources:[]){
  if(!SOURCES.has(s?.source)||s.active!==true)continue;
  const source=s.source;
  if(source==="steam"&&s.index_ready!==true)add("STEAM_INDEX_NOT_READY","warning",source);
  if(h.limits?.ready===true){
   for(const name of source==="igdb"?["igdb","igdb_auth"]:[source]){
    const l=h.limits.sources?.[name];
    if(!l)continue;
    if(Number.isFinite(l.cooldown_seconds)&&l.cooldown_seconds>0)add("PROVIDER_COOLDOWN","warning",name);
    if(Number.isSafeInteger(l.daily_budget)&&l.daily_budget>0&&Number.isSafeInteger(l.admitted_today)&&l.admitted_today>=0){
     if(l.admitted_today>=l.daily_budget)add("DAILY_BUDGET_EXHAUSTED","warning",name);
     else if(l.admitted_today/l.daily_budget>=0.8)add("DAILY_BUDGET_NEAR","info",name);
    }
   }
  }
  if(h.monitoring!==true||h.ready!==true)continue;
  const age=now-Date.parse(s.last_at);
  if(!Number.isFinite(age)||age<0||age>RECENT)add("NO_RECENT_OBSERVATION","info",source);
  else if(["error","timeout","not_ready"].includes(s.last_outcome))add("RECENT_PROVIDER_FAILURE","warning",source);
  else if(s.last_outcome==="rate_limited")add("RECENT_RATE_LIMIT","info",source);
 }
 return alerts;
}
module.exports={evaluateHealth};
