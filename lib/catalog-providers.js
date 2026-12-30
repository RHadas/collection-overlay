// Server-only. Optional sources stay disabled until licensing and the schema
// are verified. No client credentials, arbitrary upstream URLs or user data.
const {catalogQuery,normalize}=require("../search-core");
const {normalizeCoverUrl,normalizeTitle}=require("./security");
const {rankSuggestions}=require("./catalog-suggestions");
const {sameCatalogItem,catalogIds,conflictingCatalogIds}=require("../search-core");
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const {MAX_BYTES:MAX_STEAM_INDEX_BYTES,parseIndex:parseSteamIndex}=require("./steam-index-format");
const TTL=120_000, MAX_CACHE=160, TIMEOUT=4500, MAX_UPSTREAM_BYTES=2*1024*1024;
const caches=new WeakMap(),indexIdentities=new WeakMap();
let indexSequence=0;
function cacheIdentity(source,env,index){
 const keys={rawg:["RAWG_API_KEY"],tmdb:["TMDB_API_KEY"],igdb:["IGDB_CLIENT_ID","IGDB_CLIENT_SECRET"],omdb:["OMDB_API_KEY"]}[source]||[];
 if(index&&!indexIdentities.has(index))indexIdentities.set(index,++indexSequence);
 return crypto.createHash("sha256").update(JSON.stringify([keys.map(k=>env[k]||""),source==="steam"&&index?indexIdentities.get(index):0])).digest("hex");
}
const SOURCES={game:["rawg","igdb","steam"],movie:["tmdb","omdb","wikidata"]};
function enabled(type,env=process.env){
 const sources=[];
 if(type==="game"&&env.RAWG_API_KEY)sources.push("rawg");
 if(type==="movie"&&env.TMDB_API_KEY)sources.push("tmdb");
 if(env.CATALOG_V2_ENABLED==="true"){
   if(type==="game"&&env.IGDB_ENABLED==="true"&&env.IGDB_CLIENT_ID&&env.IGDB_CLIENT_SECRET)sources.push("igdb");
   if(type==="game"&&env.STEAM_CATALOG_ENABLED==="true")sources.push("steam");
   if(type==="movie"&&env.OMDB_ENABLED==="true"&&env.OMDB_API_KEY)sources.push("omdb");
   if(type==="movie"&&env.WIKIDATA_ENABLED==="true")sources.push("wikidata");
 }
 return sources;
}
function sourceAllowed(type,source){return source==="manual"||!!SOURCES[type]?.includes(source)}
const idPattern={rawg:/^\d{1,15}$/,igdb:/^\d{1,15}$/,steam:/^\d{1,10}$/,tmdb:/^\d{1,15}$/,omdb:/^tt\d{7,12}$/,wikidata:/^Q\d{1,14}$/};
function validId(source,id){return typeof id==="string"&&!!idPattern[source]?.test(id)}
function directId(q){
 if(typeof q!=="string")return null;
 if(validId("omdb",q.trim()))return {type:"movie",source:"omdb",id:q.trim()};
 const typed=/^(steam|igdb|rawg|tmdb|wikidata):([A-Za-z0-9]+)$/i.exec(q.trim());
 if(typed){const source=typed[1].toLowerCase(),id=source==="wikidata"?typed[2].toUpperCase():typed[2];if(validId(source,id))return {type:sourceAllowed("game",source)?"game":"movie",source,id};}
 try{
   const u=new URL(q);
   if(u.protocol!=="https:"||u.username||u.password||u.port)return null;
   let m;
   if(u.hostname==="store.steampowered.com"&&(m=u.pathname.match(/^\/app\/(\d{1,10})(?:\/|$)/)))return{type:"game",source:"steam",id:m[1]};
   if(["www.imdb.com","imdb.com"].includes(u.hostname)&&(m=u.pathname.match(/^\/title\/(tt\d{7,12})(?:\/|$)/)))return{type:"movie",source:"omdb",id:m[1]};
   if(["www.igdb.com","igdb.com"].includes(u.hostname)&&(m=u.pathname.match(/^\/games\/([a-z0-9-]{1,120})\/?$/i)))return{type:"game",source:"igdb",slug:m[1].toLowerCase()};
   if(["www.rawg.io","rawg.io"].includes(u.hostname)&&(m=u.pathname.match(/^\/games\/([a-z0-9-]{1,120})\/?$/i)))return{type:"game",source:"rawg",slug:m[1].toLowerCase()};
   if(["www.themoviedb.org","themoviedb.org"].includes(u.hostname)&&(m=u.pathname.match(/^\/movie\/(\d{1,15})(?:[-/]|$)/)))return{type:"movie",source:"tmdb",id:m[1]};
   if(["www.wikidata.org","wikidata.org"].includes(u.hostname)&&(m=u.pathname.match(/^\/wiki\/(Q\d{1,14})$/)))return{type:"movie",source:"wikidata",id:m[1]};
 }catch(_){}
 return null;
}
function safeCover(url){try{return normalizeCoverUrl(url)}catch(_){return null}}
const str=(v,max=200)=>typeof v==="string"?v.slice(0,max):undefined;
const list=(v)=>Array.isArray(v)?v.map(x=>typeof x==="string"?x:x?.name).filter(x=>typeof x==="string").slice(0,20).map(x=>x.slice(0,80)):[];
const iso=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v:undefined;
const unixDate=v=>Number.isSafeInteger(v)&&v>0&&v<4102444800?new Date(v*1000).toISOString().slice(0,10):undefined;
function item(type,source,id,title,cover,metadata={}){
 id=String(id??"");
 if(!validId(source,id))return null;
 try{title=normalizeTitle(title)}catch(_){return null}
 const ids={};for(const [k,v] of Object.entries(metadata.catalog_ids||{}))if(sourceAllowed(type,k)&&validId(k,String(v)))ids[k]=String(v);
 return {title,item_type:type,external_source:source,external_id:id,cover_url:safeCover(cover),metadata:{...metadata,catalog_ids:{...ids,[source]:id}}};
}
async function json(fetcher,url,opts={}){
 const signal=opts.signal?AbortSignal.any([opts.signal,AbortSignal.timeout(TIMEOUT)]):AbortSignal.timeout(TIMEOUT);
 const r=await fetcher(url,{...opts,redirect:"error",signal});
 if(!r.ok){const e=new Error("CATALOG_UPSTREAM_ERROR");e.status=r.status;if(r.status===429)e.retryAfter=r.headers?.get?.("retry-after");throw e;}
 // Real HTTP responses are bounded before JSON parsing; fixture responders may
 // implement json() only. Never log upstream URLs or response text (API keys).
 if(!r.body?.getReader)return r.json();
 const size=Number(r.headers?.get("content-length"));
 if(Number.isFinite(size)&&size>MAX_UPSTREAM_BYTES){await r.body.cancel();throw new Error("CATALOG_RESPONSE_TOO_LARGE")}
 const reader=r.body.getReader(),chunks=[];let total=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>MAX_UPSTREAM_BYTES){await reader.cancel();throw new Error("CATALOG_RESPONSE_TOO_LARGE")}chunks.push(Buffer.from(value));}}
 finally{reader.releaseLock()}
 return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
function providerJson(ctx,source,url,opts={},shared=false){
 const work=()=>json(shared?(ctx.baseFetch||ctx.fetch):ctx.fetch,url,opts);
 return ctx.limiter?ctx.limiter.run(source,work,shared?undefined:ctx.signal):work();
}
function urlWith(base,params){const u=new URL(base);for(const [k,v] of Object.entries(params))if(v!=null)u.searchParams.set(k,String(v));return u}
async function rawg(q,ctx){
 const direct=directId(q),endpoint="https://api.rawg.io/api/games";
 const j=await providerJson(ctx,"rawg",urlWith(endpoint+(direct?"/"+(direct.slug||direct.id):""),{key:ctx.env.RAWG_API_KEY,...(direct?{}:{search:q,page_size:20})}));
 const rows=direct?((direct.slug?j.slug===direct.slug:String(j.id)===direct.id)?[j]:[]):j.results;
 if(!Array.isArray(rows))throw new Error("CATALOG_INVALID_RESPONSE");
 return rows.slice(0,20).filter(x=>x&&typeof x==="object").map(x=>item("game","rawg",x.id,x.name,x.background_image,{released:iso(x.released),rating:typeof x.rating==="number"?x.rating:undefined,genres:list(x.genres),platforms:list((Array.isArray(x.platforms)?x.platforms:[]).map(p=>p?.platform))}));
}
async function tmdb(q,ctx){
 const direct=directId(q),language=/[А-Яа-яЁё]/.test(ctx.original)?"ru-RU":"en-US";
 const byImdb=direct?.source==="omdb",byId=direct?.source==="tmdb";
 const endpoint=byImdb?"https://api.themoviedb.org/3/find/"+direct.id:byId?"https://api.themoviedb.org/3/movie/"+direct.id:"https://api.themoviedb.org/3/search/movie";
 const j=await providerJson(ctx,"tmdb",urlWith(endpoint,{api_key:ctx.env.TMDB_API_KEY,language,...(byImdb?{external_source:"imdb_id"}:byId?{}:{query:q,include_adult:false})}));
 const rows=byImdb?j.movie_results:byId?(String(j.id)===direct.id?[j]:[]):j.results;if(!Array.isArray(rows))throw new Error("CATALOG_INVALID_RESPONSE");
 return rows.slice(0,20).filter(x=>x&&x.adult!==true).map(x=>item("movie","tmdb",x.id,x.title,x.poster_path&&/^\/[A-Za-z0-9._-]+$/.test(x.poster_path)?"https://image.tmdb.org/t/p/w342"+x.poster_path:null,{release_date:iso(x.release_date),overview:str(x.overview,1500),original_title:str(x.original_title),...(byImdb?{catalog_ids:{omdb:direct.id}}:{})}));
}
const igdbStates=new WeakMap();
function igdbState(ctx){const key=ctx.baseFetch||ctx.fetch;let s=igdbStates.get(key);if(!s){s={token:null,pending:null,nextAt:0,inflight:0};igdbStates.set(key,s)}return s;}
async function igdbToken(ctx){
 const clientId=ctx.env.IGDB_CLIENT_ID,key=cacheIdentity("igdb",ctx.env),state=igdbState(ctx);
 if(state.token?.key===key&&state.token.exp>Date.now()+60000)return state.token.value;
 if(state.pending?.key===key)return state.pending.promise;
 const promise=(async()=>{
   const j=await providerJson(ctx,"igdb_auth","https://id.twitch.tv/oauth2/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:clientId,client_secret:ctx.env.IGDB_CLIENT_SECRET,grant_type:"client_credentials"})},true);
   if(typeof j.access_token!=="string"||!j.access_token||!Number.isFinite(j.expires_in)||j.expires_in<=0||j.access_token.length>4096)throw new Error("IGDB_TOKEN_FAILED");
   state.token={key,value:j.access_token,exp:Date.now()+j.expires_in*1000};return j.access_token;
 })();
 state.pending={key,promise};try{return await promise}finally{if(state.pending?.promise===promise)state.pending=null}
}
async function igdbRequest(ctx,endpoint,body){
 const token=await igdbToken(ctx),state=igdbState(ctx),now=Date.now(),slot=Math.max(state.nextAt,now);
 if(slot-now>2000||state.inflight>=8||ctx.signal?.aborted)throw new Error("IGDB_BUSY");
 state.nextAt=slot+260;
 state.inflight++;
 try{
   if(slot>now)await new Promise(r=>setTimeout(r,slot-now));
   if(ctx.signal?.aborted)throw new Error("CATALOG_TIMEOUT");
   const j=await providerJson(ctx,"igdb","https://api.igdb.com/v4/"+endpoint,{method:"POST",headers:{"Client-ID":ctx.env.IGDB_CLIENT_ID,Authorization:"Bearer "+token,Accept:"application/json","Content-Type":"text/plain"},body});
   if(!Array.isArray(j))throw new Error("IGDB_INVALID_RESPONSE");return j.slice(0,50);
 }finally{state.inflight--}
}
const IGDB_FIELDS="fields id,slug,name,first_release_date,genres.name,platforms.name,cover.image_id,summary,alternative_names.name,external_games.uid,external_games.url;";
function steamLinks(x){
 const ids=new Set();
 for(const e of Array.isArray(x.external_games)?x.external_games:[]){const d=directId(e.url||"");if(d?.source==="steam"&&String(e.uid)===d.id)ids.add(d.id)}
 return ids.size===1?[...ids][0]:null;
}
async function igdb(q,ctx){
 const direct=directId(q);
 let rows;
 if(direct?.source==="igdb"){
   const clause=direct.slug?"slug = "+JSON.stringify(direct.slug):"id = "+direct.id;
   rows=(await igdbRequest(ctx,"games",IGDB_FIELDS+" where "+clause+"; limit 2;")).filter(x=>direct.slug?x?.slug===direct.slug:String(x?.id)===direct.id);
   if(rows.length!==1)return[];
 }else if(direct?.source==="steam"){
   const links=await igdbRequest(ctx,"external_games","fields game,uid,url; where uid = "+JSON.stringify(direct.id)+"; limit 50;");
   const ids=[...new Set(links.filter(e=>{const link=directId(e?.url||"");return link?.source==="steam"&&link.id===direct.id&&String(e.uid)===direct.id&&Number.isSafeInteger(e.game)&&e.game>0}).map(e=>e.game))];
   if(ids.length!==1)return[];
   rows=(await igdbRequest(ctx,"games",IGDB_FIELDS+" where id = ("+ids.join(",")+"); limit 20;")).filter(x=>x?.id===ids[0]);
 }else{
   // JSON quoting plus removal of control chars prevents Apicalypse injection.
   rows=await igdbRequest(ctx,"games",IGDB_FIELDS+" search "+JSON.stringify(q.replace(/[\x00-\x1f]/g," "))+"; limit 20;");
 }
 return rows.filter(Boolean).map(x=>{
   const cover=/^[a-zA-Z0-9_]+$/.test(x.cover?.image_id||"")?"https://images.igdb.com/igdb/image/upload/t_cover_big/"+x.cover.image_id+".jpg":null;
   const sid=direct?.source==="steam"?direct.id:steamLinks(x);
   return item("game","igdb",x.id,x.name,cover,{released:unixDate(x.first_release_date),genres:list(x.genres),platforms:list(x.platforms),overview:str(x.summary,1500),alternative_titles:list(x.alternative_names),...(sid?{appid:sid,catalog_ids:{steam:sid}}:{})});
 });
}
let steamIndex;
function steamIndexReady(){try{return getSteamIndex().length>0}catch(_){return false}}
function getSteamIndex(){
 if(steamIndex)return steamIndex;
 const file=path.join(__dirname,"steam-catalog.json");
 let rows;
 try{
  const stat=fs.statSync(file);
  if(!stat.isFile()||stat.size>MAX_STEAM_INDEX_BYTES)throw new Error("STEAM_INDEX_NOT_READY");
  rows=parseSteamIndex(fs.readFileSync(file,"utf8"));
 }catch(_){throw new Error("STEAM_INDEX_NOT_READY");}
 steamIndex=rows.map(x=>({id:String(x.appid),name:x.name,key:normalize(x.name)}));
 return steamIndex;
}
function steamSearch(rows,q){
 const direct=directId(q),key=normalize(q);
 if(direct)return direct.source==="steam"?rows.filter(x=>x.id===direct.id).slice(0,1):[];
 if(!key)return[];
 const exact=[],prefix=[],contains=[];
 for(const x of rows){if(x.key===key){if(exact.length<20)exact.push(x);if(exact.length===20)break;}else if(x.key.startsWith(key)){if(prefix.length<20)prefix.push(x);}else if(x.key.includes(key)&&contains.length<20)contains.push(x);}
 return [...exact.slice(0,20),...prefix.slice(0,20),...contains].slice(0,20);
}
async function steam(q,ctx){
 return steamSearch(ctx.steamIndex||getSteamIndex(),q).map(x=>item("game","steam",x.id,x.name,"https://cdn.cloudflare.steamstatic.com/steam/apps/"+x.id+"/header.jpg",{appid:x.id}));
}
async function omdb(q,ctx){
 const direct=directId(q);
 const j=await providerJson(ctx,"omdb",urlWith("https://www.omdbapi.com/",{apikey:ctx.env.OMDB_API_KEY,type:"movie",...(direct?{i:direct.id}:{s:q})}));
 if(j.Response==="False"){if(/not found/i.test(j.Error||""))return[];throw new Error("OMDB_UPSTREAM_ERROR")}
 if(direct&&j.imdbID!==direct.id)throw new Error("OMDB_ID_MISMATCH");
 const rows=direct?[j]:j.Search;if(!Array.isArray(rows))throw new Error("OMDB_INVALID_RESPONSE");
 // Posters from OMDb are deliberately not used: their separate licensing is not assumed.
 return rows.slice(0,20).filter(x=>x?.Type==="movie").map(x=>item("movie","omdb",x.imdbID,x.Title,null,{original_title:str(x.Title),year:/^\d{4}$/.test(x.Year)?x.Year:undefined,overview:x.Plot!=="N/A"?str(x.Plot,1500):undefined,genres:x.Genre&&x.Genre!=="N/A"?list(x.Genre.split(", ")):[]}));
}
const FILM_TYPES=new Set(["Q11424","Q202866","Q506240","Q24862","Q130232","Q93204"]);
const claimValues=(entity,p)=>(Array.isArray(entity.claims?.[p])?entity.claims[p]:[]).filter(c=>c&&c.rank!=="deprecated").map(c=>c.mainsnak?.datavalue?.value).filter(Boolean);
const claimItemId=v=>validId("wikidata",v?.id)?v.id:v?.["entity-type"]==="item"&&Number.isSafeInteger(v["numeric-id"])&&v["numeric-id"]>0?"Q"+v["numeric-id"]:null;
const uniqueClaim=(entity,property,valid)=>{const ids=[...new Set(claimValues(entity,property).filter(valid))];return ids.length===1?ids[0]:null;};
async function wikidata(q,ctx){
 const direct=directId(q);
 if(direct&&direct.source!=="wikidata")return [];
 const language=/[А-Яа-яЁё]/.test(ctx.original)?"ru":"en";
 const endpoint="https://www.wikidata.org/w/api.php";
 const options={headers:{"User-Agent":"StreamerCollection/2.0 (streamercollection.app@proton.me)"}};
 let ids;
 if(direct)ids=[direct.id];else{
   const j=await providerJson(ctx,"wikidata",urlWith(endpoint,{action:"wbsearchentities",search:/[А-Яа-яЁё]/.test(ctx.original)?ctx.original:q,language,limit:10,format:"json",type:"item"}),options);
   if(!Array.isArray(j.search))throw new Error("WIKIDATA_INVALID_RESPONSE");
   ids=[...new Set(j.search.slice(0,10).map(x=>x?.id).filter(x=>validId("wikidata",x)))];
 }
 if(!ids.length)return[];
 const details=await providerJson(ctx,"wikidata",urlWith(endpoint,{action:"wbgetentities",ids:ids.join("|"),props:"labels|claims",languages:[...new Set([language,"en","mul"])].join("|"),format:"json"}),options);
 if(!details.entities||typeof details.entities!=="object")throw new Error("WIKIDATA_INVALID_RESPONSE");
 return ids.map(id=>{
   const e=Array.isArray(details.entities)?details.entities.find(x=>x?.id===id):Object.hasOwn(details.entities,id)?details.entities[id]:null;
   const found=!!e&&typeof e==="object"&&!Object.hasOwn(e,"missing")&&(e.id==null||e.id===id);
   if(!found){ctx.diagnostics?.({entity_found:false});return null;}
   const classes=claimValues(e,"P31").map(claimItemId),genres=claimValues(e,"P136").map(claimItemId);
   const film=classes.some(v=>FILM_TYPES.has(v)),restricted=classes.includes("Q206287")||genres.some(v=>["Q185529","Q178061"].includes(v));
   const imdb=uniqueClaim(e,"P345",v=>validId("omdb",v)),tmdb=uniqueClaim(e,"P4947",v=>validId("tmdb",v));
   const kinopoiskId=uniqueClaim(e,"P2603",v=>typeof v==="string"&&/^\d{1,12}$/.test(v));
   const originalTitle=e.labels?.en?.value||e.labels?.mul?.value;
   const title=e.labels?.[language]?.value||originalTitle;
   ctx.diagnostics?.({entity_found:true,film_type:film,restricted,has_label:typeof title==="string"&&!!title,has_unique_imdb:!!imdb,has_unique_tmdb:!!tmdb});
   if(!film||restricted)return null;
   const date=claimValues(e,"P577").find(v=>v.precision>=11&&/^\+\d{4}-\d{2}-\d{2}T/.test(v.time||""));
   return item("movie","wikidata",id,title,null,{original_title:str(originalTitle),release_date:date?.time.slice(1,11),...(kinopoiskId?{kinopoisk_id:kinopoiskId}:{}),catalog_ids:{...(imdb?{omdb:imdb}:{}),...(tmdb?{tmdb}:{})}});
 });
}
const providers={rawg,tmdb,igdb,steam,omdb,wikidata};
function mergeCandidates(rows){
 const out=[];
 const ids=catalogIds;
 const conflict=conflictingCatalogIds;
 function merge(old,x){
   // Retain original primary identifier; fill missing fields only.
   const metadata={...x.metadata,...old.metadata,catalog_ids:{...ids(x),...ids(old)}};
   for(const [k,v] of Object.entries(x.metadata||{}))if(metadata[k]==null||metadata[k]===""||Array.isArray(metadata[k])&&!metadata[k].length)metadata[k]=v;
   old.metadata=metadata;if(!old.cover_url)old.cover_url=x.cover_url;
 }
 for(const x of rows.filter(Boolean)){
   const matches=out.filter(y=>sameCatalogItem(x,y));
   if(!matches.length){out.push(x);continue}
   if(matches.some((a,i)=>matches.slice(i+1).some(b=>conflict(a,b)))){out.push(x);continue}
   const old=matches[0];merge(old,x);
   for(const extra of matches.slice(1)){merge(old,extra);out.splice(out.indexOf(extra),1)}
 }
 return out;
}
function cached(fetcher,key,fn,onHit,onBusy){
 let map=caches.get(fetcher);if(!map){map=new Map();caches.set(fetcher,map)}
 const old=map.get(key);
 if(old&&(old.pending||old.exp>Date.now())){onHit?.();map.delete(key);map.set(key,old);return old.promise;}
 if(old)map.delete(key);
 // Never evict active work: under pressure reject new distinct misses, but
 // identical pending requests can still coalesce. TTL starts on completion.
 if(map.size>=MAX_CACHE){
  for(const [k,v] of map){if(!v.pending){map.delete(k);break;}}
  if(map.size>=MAX_CACHE){onBusy?.();return Promise.reject(new Error("CATALOG_CACHE_BUSY"));}
 }
 const entry={pending:true,exp:0,promise:null};
 entry.promise=Promise.resolve().then(fn).then(value=>{entry.pending=false;entry.exp=Date.now()+TTL;return value},e=>{if(map.get(key)===entry)map.delete(key);throw e});
 map.set(key,entry);return entry.promise;
}
async function lookup(type,query,opts={}){
 const env=opts.env||process.env,fetcher=opts.fetch||global.fetch,sourceList=enabled(type,env),direct=directId(query);
 if(!sourceList.length)throw new Error("CATALOG_NOT_CONFIGURED");
 if(direct&&direct.type!==type)return {results:[],unavailable:[],sources:[]};
 const q=direct?query:opts.expand===false?query:catalogQuery(query,type);
 const selected=sourceList.filter(s=>!direct||direct.source===s||direct.source==="steam"&&s==="igdb"||direct.source==="omdb"&&s==="tmdb");
 if(!selected.length)return{results:[],unavailable:[],sources:[]};
 const ctx={env,fetch:fetcher,baseFetch:fetcher,original:query,steamIndex:opts.steamIndex,limiter:opts.limiter,diagnostics:opts.diagnostics};
 const attempts=await Promise.allSettled(selected.map(source=>cached(fetcher,JSON.stringify([source,q,/[А-Яа-яЁё]/.test(query),source==="wikidata"?query:"",cacheIdentity(source,env,opts.steamIndex),!!opts.limiter]),async()=>{
   let timer;
   const started=Date.now();
   const controller=new AbortController();
   const boundedFetch=(url,options={})=>fetcher(url,{...options,signal:options.signal?AbortSignal.any([options.signal,controller.signal]):controller.signal});
   try{const result=await Promise.race([providers[source](q,{...ctx,fetch:boundedFetch,signal:controller.signal}),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error("CATALOG_TIMEOUT"))},5500)})]);opts.health?.observe(source,"ok",Date.now()-started);return result;}
   catch(e){opts.health?.observe(source,require("./catalog-health").outcome(e),Date.now()-started);throw e;}
   finally{clearTimeout(timer)}
 },()=>opts.health?.observe(source,"cache"),()=>opts.health?.observe(source,"rate_limited",0))));
 const unavailable=selected.filter((_,i)=>attempts[i].status==="rejected");
 if(unavailable.length===selected.length)throw new Error("CATALOG_LOOKUP_FAILED");
 const results=mergeCandidates(attempts.flatMap(a=>a.status==="fulfilled"?a.value.filter(Boolean).map(x=>structuredClone(x)):[]));
 return {results:opts.rank===false?results:direct?results.slice(0,8):rankSuggestions(query,results,8,q),unavailable,sources:selected};
}
module.exports={lookup,sourceAllowed,validId,directId,mergeCandidates,steamSearch,enabled,steamIndexReady,json};
