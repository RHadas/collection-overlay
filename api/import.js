const {createHealth,flushHealth}=require("../lib/catalog-health");
const {createLimiter}=require("../lib/catalog-limits");
const {readPages}=require("../lib/read-pages");
const {effectiveEnv}=require("../lib/feature-controls");
const{getSupabase,send,getSession,requireSameOrigin,checkRateLimit,method}=require("../lib/server");
const{moderatorWrite}=require("../lib/moderator-access");
const{requireCollectionScope}=require("../lib/collection-scope");
const{normalizeCoverUrl,normalizeTitle,normalizeMetadata}=require("../lib/security");
const{normalizeMatchTitle,selectCatalogMatch}=require("../lib/import-classifier");
const{gameAlias,reviewQuery,exactAliasMatches,sameGameAlias}=require("../lib/import-aliases");
const{applyResolvedItems}=require("../lib/import-batch");
const {lookup,directId}=require("../lib/catalog-providers");
const {sameCatalogItem,compatibleReleaseYear}=require("../search-core");
async function searchType(name,type,env,health,limiter){
 const found=await lookup(type,name,{expand:false,rank:false,env,health,limiter});
 if(found.unavailable.length)throw new Error("CATALOG_LOOKUP_FAILED");
 return found.results;
}
async function resolveJob(job,defaultType,env,health,limiter){
const searchGame=name=>searchType(name,"game",env,health,limiter);
const searchMovie=name=>searchType(name,"movie",env,health,limiter);
const direct=directId(job.name);
if(direct){
 if((job.type||defaultType)&&(job.type||defaultType)!==direct.type)throw new Error("INVALID_IMPORT_TYPE");
 const candidates=await searchType(job.name,direct.type,env,health,limiter);
 if(candidates.length!==1)throw new Error(candidates.length?"TITLE_AMBIGUOUS":"TITLE_NOT_FOUND");
 return candidates[0];
}
if(!job.explicit&&defaultType){
  const alias=defaultType==="game"?gameAlias(job.name):null;
  const candidates=defaultType==="game"?await searchGame(alias?.query||job.name,10):await searchMovie(job.name);
  if(alias){
    const matches=exactAliasMatches(job.name,candidates);
    if(matches.length>1)throw new Error("TITLE_AMBIGUOUS");
    if(matches.length===1)return matches[0];
    // An alias is a search hint, not permission to attach a similar sequel or edition.
    throw new Error("TITLE_NOT_FOUND");
  }
  // A unique normalized exact match within the chosen catalog is safe even if a sequel is similar.
  const key=normalizeMatchTitle(job.name),exact=candidates.filter(x=>normalizeMatchTitle(x.title)===key);
  const uniqueExact=[...new Map(exact.map(x=>[x.external_source+":"+x.external_id,x])).values()];
  if(uniqueExact.length>1)throw new Error("TITLE_AMBIGUOUS");
  if(uniqueExact.length===1)return uniqueExact[0];
  const {best,confident}=selectCatalogMatch(job.name,candidates);
  if(!best||best.match_score<.86)throw new Error("TITLE_NOT_FOUND");
  if(!confident)throw new Error("TITLE_AMBIGUOUS");
  const {match_score,...item}=best;return item;
}
if(job.explicit){const c=job.type==="game"?await searchGame(job.name):await searchMovie(job.name),{best,confident}=selectCatalogMatch(job.name,c);if(best&&best.match_score>=.86&&!confident)throw new Error("TITLE_AMBIGUOUS");const v=best&&confident?best:{title:job.name,item_type:job.type,external_source:"manual",cover_url:null,metadata:{}};const{match_score,...item}=v;return item;}const[g,m]=await Promise.allSettled([searchGame(job.name),searchMovie(job.name)]);if(g.status!=="fulfilled"||m.status!=="fulfilled")throw new Error("CATALOG_LOOKUP_FAILED");const c=[...g.value,...m.value];if(!c.length)throw new Error("TYPE_NOT_FOUND_USE_GAME_OR_MOVIE_PREFIX");const{best,confident}=selectCatalogMatch(job.name,c);if(!best||!confident)throw new Error("TYPE_UNCLEAR_USE_GAME_OR_MOVIE_PREFIX");const{match_score,...item}=best;return item;}
const { parseJobs } = require("../lib/import-parse");
const { enrichmentPatch } = require("../lib/import-enrich");
function shouldEnrich(old,item){return Object.keys(enrichmentPatch(old,item)).length>0;}
module.exports=async function handler(req,res){if(!method(req,res,["POST"]))return;if(!requireSameOrigin(req,res))return;const db=getSupabase(),session=getSession(req);if(!(await checkRateLimit(req,res,db,"collection_import",3,60,session&&session.sub)))return;const auth=await requireCollectionScope(req,res,db);if(!auth)return;const defaultType=(req.body||{}).default_type;if(defaultType!==undefined&&defaultType!=="game"&&defaultType!=="movie")return send(res,400,{error:"INVALID_IMPORT_TYPE"});const input=String((req.body||{}).text||"");if(!input.trim()||input.length>200000)return send(res,400,{error:"TEXT_REQUIRED_OR_TOO_LARGE"});let jobs;try{jobs=parseJobs(input,(req.body||{}).format)}catch(e){return send(res,400,{error:e.message})}if(!jobs.length)return send(res,400,{error:"NO_IMPORT_ITEMS"});if(jobs.length>40)return send(res,413,{error:"TOO_MANY_ITEMS",max_items:40});const env=await effectiveEnv(db),health=createHealth(),limiter=createLimiter(db);const entries=new Array(jobs.length);let cursor=0;async function worker(){while(true){const i=cursor++;if(i>=jobs.length)return;try{const item=await resolveJob(jobs[i],defaultType,env,health,limiter);item.title=normalizeTitle(item.title||jobs[i].name);item.cover_url=normalizeCoverUrl(item.cover_url);item.metadata=normalizeMetadata(item.metadata);if(item.external_id!=null)item.external_id=String(item.external_id).slice(0,128);entries[i]={job:jobs[i],item};}catch(e){const kind=jobs[i].type||defaultType||null;entries[i]={job:jobs[i],reviewType:kind,reviewQuery:reviewQuery(jobs[i].name,kind),error:e.code||e.message||"IMPORT_ERROR"};}}}await Promise.all(Array.from({length:Math.min(5,jobs.length)},worker));await flushHealth(db,health);if(auth.moderator&&!(await requireCollectionScope(req,res,db)))return;const snapshots=new Map();
async function readType(type,refresh=false){
 if(!refresh&&snapshots.has(type))return snapshots.get(type);
 const response=await readPages(options=>db.from("collection_items").select("*",options).eq("twitch_user_id",auth.collectionId).eq("item_type",type).order("id"));
 if(!response.error)snapshots.set(type,response.data||[]);
 return response.error?null:snapshots.get(type);
}
const ops={
 async findExisting(item){
  const data=await readType(item.item_type);
  if(!data)return{data:null,error:new Error("DATABASE_ERROR")};
  const matches=data.filter(x=>sameCatalogItem(x,item)||(item.item_type==="game"&&!x.external_id&&compatibleReleaseYear(x,item)&&sameGameAlias(x.title,item.title)));
  if(matches.length>1)return{data:null,error:new Error("TITLE_AMBIGUOUS")};
  return{data:matches[0]||null,error:null};
 },
 shouldUpdate:shouldEnrich,
 async insert(item){
  const response=auth.moderator?await moderatorWrite(db,auth,"insert",null,item):await db.from("collection_items").insert({...item,twitch_user_id:auth.collectionId}).select("*").single();
  if(response.error?.code==="23505")await readType(item.item_type,true);
  else if(!response.error&&response.data)snapshots.get(item.item_type)?.push(response.data);
  else if(!response.error)await readType(item.item_type,true);
  return{error:response.error};
 },
 async update(id,item,old){
  const patch=enrichmentPatch(old,item);
  const{data,error}=auth.moderator?await moderatorWrite(db,auth,"update",id,patch):await db.from("collection_items").update({...patch,updated_at:new Date().toISOString()}).eq("id",id).eq("twitch_user_id",auth.collectionId).select("id").maybeSingle();
  if(error)throw error;if(!data)throw new Error("NOT_FOUND");
  Object.assign(old,patch);
 }
};return send(res,200,await applyResolvedItems(entries,ops));};

