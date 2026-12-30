const {effectiveEnv}=require("../lib/feature-controls");
const {createHealth,flushHealth}=require("../lib/catalog-health");
const {createLimiter}=require("../lib/catalog-limits");
const {lookup}=require("../lib/catalog-providers");
const {requireCollectionScope}=require("../lib/collection-scope");
const {getSupabase,send,getSession,checkRateLimit,method}=require("../lib/server");
module.exports=async function handler(req,res){
 if(!method(req,res,["GET"]))return;
 const db=getSupabase(),session=getSession(req);
 if(!(await checkRateLimit(req,res,db,"search",60,60,session&&session.sub)))return;
 if(!(await requireCollectionScope(req,res,db)))return;
 const type=req.query.type==="movie"?"movie":"game",q=String(req.query.q||"").trim();
 if(q.length<2)return send(res,400,{error:"QUERY_TOO_SHORT"});
 if(q.length>120)return send(res,400,{error:"QUERY_TOO_LONG"});
 const health=createHealth();
 try{const result=await lookup(type,q,{env:await effectiveEnv(db),health,limiter:createLimiter(db)});await flushHealth(db,health);return send(res,200,result)}
 catch(e){await flushHealth(db,health);return send(res,e.message==="CATALOG_NOT_CONFIGURED"?503:502,{error:e.message==="CATALOG_NOT_CONFIGURED"?(type==="game"?"RAWG_NOT_CONFIGURED":"TMDB_NOT_CONFIGURED"):"SEARCH_FAILED"})}
};
