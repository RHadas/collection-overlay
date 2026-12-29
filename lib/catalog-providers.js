// Server-only. Optional sources stay disabled until licensing and the schema
// are verified. No client credentials, arbitrary upstream URLs or user data.
const {catalogQuery,normalize}=require("../search-core");
const {normalizeCoverUrl,normalizeTitle}=require("./security");
const {rankSuggestions}=require("./catalog-suggestions");
const {sameCatalogItem}=require("../search-core");
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const TTL=120_000, MAX_CACHE=160, TIMEOUT=4500;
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
 const steamId=/^steam:(\d{1,10})$/i.exec(q.trim());
 if(steamId)return {type:"game",source:"steam",id:steamId[1]};
 try{
   const u=new URL(q);
   if(u.protocol!=="https:"||u.username||u.password||u.port)return null;
   let m;
   if(u.hostname==="store.steampowered.com"&&(m=u.pathname.match(/^\/app\/(\d{1,10})(?:\/|$)/)))return{type:"game",source:"steam",id:m[1]};
   if(["www.imdb.com","imdb.com"].includes(u.hostname)&&(m=u.pathname.match(/^\/title\/(tt\d{7,12})(?:\/|$)/)))return{type:"movie",source:"omdb",id:m[1]};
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
 if(!r.ok)throw new Error("CATALOG_UPSTREAM_ERROR");
 return r.json();
}
function urlWith(base,params){const u=new URL(base);for(const [k,v] of Object.entries(params))if(v!=null)u.searchParams.set(k,String(v));return u}
async function rawg(q,ctx){
 const j=await json(ctx.fetch,urlWith("https://api.rawg.io/api/games",{key:ctx.env.RAWG_API_KEY,search:q,page_size:20}));
 if(!Array.isArray(j.results))throw new Error("CATALOG_INVALID_RESPONSE");
 return j.results.filter(x=>x&&typeof x==="object").map(x=>item("game","rawg",x.id,x.name,x.background_image,{released:iso(x.released),rating:typeof x.rating==="number"?x.rating:undefined,genres:list(x.genres),platforms:list((Array.isArray(x.platforms)?x.platforms:[]).map(p=>p?.platform))}));
}
async function tmdb(q,ctx){
 const direct=directId(q),language=/[А-Яа-яЁё]/.test(ctx.original)?"ru-RU":"en-US";
 const endpoint=direct?.source==="omdb"?"https://api.themoviedb.org/3/find/"+direct.id:"https://api.themoviedb.org/3/search/movie";
 const j=await json(ctx.fetch,urlWith(endpoint,{api_key:ctx.env.TMDB_API_KEY,language,...(direct?{external_source:"imdb_id"}:{query:q,include_adult:false})}));
 const rows=direct?j.movie_results:j.results;if(!Array.isArray(rows))throw new Error("CATALOG_INVALID_RESPONSE");
 return rows.filter(x=>x&&x.adult!==true).map(x=>item("movie","tmdb",x.id,x.title,x.poster_path&&/^\/[A-Za-z0-9._-]+$/.test(x.poster_path)?"https://image.tmdb.org/t/p/w342"+x.poster_path:null,{release_date:iso(x.release_date),overview:str(x.overview,1500),original_title:str(x.original_title),...(direct?{catalog_ids:{omdb:direct.id}}:{})}));
}
let tokenState=null, tokenPending=null, nextIgdbAt=0;
async function igdbToken(ctx){
 const clientId=ctx.env.IGDB_CLIENT_ID,key=cacheIdentity("igdb",ctx.env);
 if(tokenState?.key===key&&tokenState.exp>Date.now()+60000)return tokenState.value;
 if(tokenPending?.key===key)return tokenPending.promise;
 const promise=(async()=>{
   const j=await json(ctx.fetch,"https://id.twitch.tv/oauth2/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:clientId,client_secret:ctx.env.IGDB_CLIENT_SECRET,grant_type:"client_credentials"})});
   if(typeof j.access_token!=="string"||!Number.isFinite(j.expires_in))throw new Error("IGDB_TOKEN_FAILED");
   tokenState={key,value:j.access_token,exp:Date.now()+j.expires_in*1000};return j.access_token;
 })();
 tokenPending={key,promise};try{return await promise}finally{if(tokenPending?.promise===promise)tokenPending=null}
}
async function igdbRequest(ctx,endpoint,body){
 const token=await igdbToken(ctx),now=Date.now(),slot=Math.max(nextIgdbAt,now);
 if(slot-now>2000)throw new Error("IGDB_BUSY");
 nextIgdbAt=slot+260;
 if(slot>now)await new Promise(r=>setTimeout(r,slot-now));
 const j=await json(ctx.fetch,"https://api.igdb.com/v4/"+endpoint,{method:"POST",headers:{"Client-ID":ctx.env.IGDB_CLIENT_ID,Authorization:"Bearer "+token,Accept:"application/json","Content-Type":"text/plain"},body});
 if(!Array.isArray(j))throw new Error("IGDB_INVALID_RESPONSE");return j;
}
const IGDB_FIELDS="fields id,name,first_release_date,genres.name,platforms.name,cover.image_id,summary,alternative_names.name,external_games.uid,external_games.url;";
function steamLinks(x){
 const ids=new Set();
 for(const e of x.external_games||[]){const d=directId(e.url||"");if(d?.source==="steam"&&String(e.uid)===d.id)ids.add(d.id)}
 return ids.size===1?[...ids][0]:null;
}
async function igdb(q,ctx){
 const direct=directId(q);
 let rows;
 if(direct){
   const links=await igdbRequest(ctx,"external_games","fields game,uid,url; where uid = "+JSON.stringify(direct.id)+"; limit 50;");
   const ids=[...new Set(links.filter(e=>directId(e.url||"")?.id===direct.id&&Number.isSafeInteger(e.game)&&e.game>0).map(e=>e.game))];
   if(ids.length!==1)return[];
   rows=(await igdbRequest(ctx,"games",IGDB_FIELDS+" where id = ("+ids.join(",")+"); limit 20;")).filter(x=>x?.id===ids[0]);
 }else{
   // JSON quoting plus removal of control chars prevents Apicalypse injection.
   rows=await igdbRequest(ctx,"games",IGDB_FIELDS+" search "+JSON.stringify(q.replace(/[\x00-\x1f]/g," "))+"; limit 20;");
 }
 return rows.filter(Boolean).map(x=>{
   const cover=/^[a-zA-Z0-9_]+$/.test(x.cover?.image_id||"")?"https://images.igdb.com/igdb/image/upload/t_cover_big/"+x.cover.image_id+".jpg":null;
   const sid=direct?.id||steamLinks(x);
   return item("game","igdb",x.id,x.name,cover,{released:unixDate(x.first_release_date),genres:list(x.genres),platforms:list(x.platforms),overview:str(x.summary,1500),alternative_titles:list(x.alternative_names),...(sid?{appid:sid,catalog_ids:{steam:sid}}:{})});
 });
}
let steamIndex;
function getSteamIndex(){
 if(steamIndex)return steamIndex;
 const file=path.join(__dirname,"steam-catalog.json");
 if(!fs.existsSync(file))throw new Error("STEAM_INDEX_NOT_READY");
 const rows=JSON.parse(fs.readFileSync(file,"utf8"));
 if(!Array.isArray(rows))throw new Error("STEAM_INDEX_NOT_READY");
 steamIndex=rows.filter(x=>validId("steam",String(x.appid))&&typeof x.name==="string").map(x=>({id:String(x.appid),name:x.name,key:normalize(x.name)}));
 return steamIndex;
}
function steamSearch(rows,q){
 const direct=directId(q),key=normalize(q);
 if(direct)return rows.filter(x=>x.id===direct.id).slice(0,1);
 if(!key)return[];
 const exact=[],prefix=[],contains=[];
 for(const x of rows){if(x.key===key)exact.push(x);else if(x.key.startsWith(key))prefix.push(x);else if(x.key.includes(key)&&contains.length<20)contains.push(x);}
 return [...exact.slice(0,20),...prefix.slice(0,20),...contains].slice(0,20);
}
async function steam(q,ctx){
 return steamSearch(ctx.steamIndex||getSteamIndex(),q).map(x=>item("game","steam",x.id,x.name,"https://cdn.cloudflare.steamstatic.com/steam/apps/"+x.id+"/header.jpg",{appid:x.id}));
}
async function omdb(q,ctx){
 const direct=directId(q);
 const j=await json(ctx.fetch,urlWith("https://www.omdbapi.com/",{apikey:ctx.env.OMDB_API_KEY,type:"movie",...(direct?{i:direct.id}:{s:q})}));
 if(j.Response==="False"){if(/not found/i.test(j.Error||""))return[];throw new Error("OMDB_UPSTREAM_ERROR")}
 const rows=direct?[j]:j.Search;if(!Array.isArray(rows))throw new Error("OMDB_INVALID_RESPONSE");
 // Posters from OMDb are deliberately not used: their separate licensing is not assumed.
 return rows.filter(x=>x.Type==="movie").map(x=>item("movie","omdb",x.imdbID,x.Title,null,{original_title:str(x.Title),year:/^\d{4}$/.test(x.Year)?x.Year:undefined,overview:x.Plot!=="N/A"?str(x.Plot,1500):undefined,genres:x.Genre&&x.Genre!=="N/A"?list(x.Genre.split(", ")):[]}));
}
const FILM_TYPES=new Set(["Q11424","Q202866","Q506240","Q24862","Q130232","Q93204"]);
const claimValues=(entity,p)=>(entity.claims?.[p]||[]).filter(c=>c.rank!=="deprecated").map(c=>c.mainsnak?.datavalue?.value).filter(Boolean);
async function wikidata(q,ctx){
 if(directId(q))return [];
 const language=/[А-Яа-яЁё]/.test(ctx.original)?"ru":"en";
 const endpoint="https://www.wikidata.org/w/api.php";
 const options={headers:{"User-Agent":"StreamerCollection/2.0 (streamercollection.app@proton.me)"}};
 const j=await json(ctx.fetch,urlWith(endpoint,{action:"wbsearchentities",search:/[А-Яа-яЁё]/.test(ctx.original)?ctx.original:q,language,limit:10,format:"json",type:"item"}),options);
 if(!Array.isArray(j.search))throw new Error("WIKIDATA_INVALID_RESPONSE");
 const ids=j.search.map(x=>x.id).filter(x=>validId("wikidata",x));if(!ids.length)return[];
 const details=await json(ctx.fetch,urlWith(endpoint,{action:"wbgetentities",ids:ids.join("|"),props:"labels|claims",languages:language+"|en",format:"json"}),options);
 if(!details.entities)throw new Error("WIKIDATA_INVALID_RESPONSE");
 return ids.map(id=>details.entities[id]).filter(e=>e&&claimValues(e,"P31").some(v=>FILM_TYPES.has(v.id))&&!claimValues(e,"P31").some(v=>v.id==="Q206287")&&!claimValues(e,"P136").some(v=>["Q185529","Q178061"].includes(v.id))).map(e=>{
   const imdbIds=[...new Set(claimValues(e,"P345").filter(v=>validId("omdb",v)))];
   const imdb=imdbIds.length===1?imdbIds[0]:null;
   const kpIds=[...new Set(claimValues(e,"P2603").filter(v=>typeof v==="string"&&/^\d{1,12}$/.test(v)))];
   const kinopoiskId=kpIds.length===1?kpIds[0]:null;
   const date=claimValues(e,"P577").find(v=>v.precision>=11&&/^\+\d{4}-\d{2}-\d{2}T/.test(v.time||""));
   return item("movie","wikidata",e.id,e.labels?.[language]?.value||e.labels?.en?.value,null,{original_title:str(e.labels?.en?.value),release_date:date?.time.slice(1,11),...(kinopoiskId?{kinopoisk_id:kinopoiskId}:{}),...(imdb?{catalog_ids:{omdb:imdb}}:{})});
 });
}
const providers={rawg,tmdb,igdb,steam,omdb,wikidata};
function mergeCandidates(rows){
 const out=[];
 const ids=x=>({...x.metadata?.catalog_ids,[x.external_source]:String(x.external_id)});
 const conflict=(a,b)=>Object.keys(ids(a)).some(k=>ids(b)[k]&&ids(a)[k]!==ids(b)[k]);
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
function cached(fetcher,key,fn){
 let map=caches.get(fetcher);if(!map){map=new Map();caches.set(fetcher,map)}
 const old=map.get(key);if(old&&old.exp>Date.now())return old.promise;
 const entry={exp:Date.now()+TTL,promise:null};entry.promise=Promise.resolve().then(fn).catch(e=>{if(map.get(key)===entry)map.delete(key);throw e});
 map.delete(key);map.set(key,entry);while(map.size>MAX_CACHE)map.delete(map.keys().next().value);
 return entry.promise;
}
async function lookup(type,query,opts={}){
 const env=opts.env||process.env,fetcher=opts.fetch||global.fetch,sourceList=enabled(type,env),direct=directId(query);
 if(!sourceList.length)throw new Error("CATALOG_NOT_CONFIGURED");
 if(direct&&direct.type!==type)return {results:[],unavailable:[],sources:[]};
 const q=direct?query:opts.expand===false?query:catalogQuery(query,type);
 const selected=sourceList.filter(s=>!direct||direct.source==="steam"&&["steam","igdb"].includes(s)||direct.source==="omdb"&&["tmdb","omdb"].includes(s));
 if(!selected.length)return{results:[],unavailable:[],sources:[]};
 const ctx={env,fetch:fetcher,original:query,steamIndex:opts.steamIndex};
 const attempts=await Promise.allSettled(selected.map(source=>cached(fetcher,JSON.stringify([source,q,/[А-Яа-яЁё]/.test(query),cacheIdentity(source,env,opts.steamIndex)]),async()=>{
   let timer;
   const controller=new AbortController();
   const boundedFetch=(url,options={})=>fetcher(url,{...options,signal:options.signal?AbortSignal.any([options.signal,controller.signal]):controller.signal});
   try{return await Promise.race([providers[source](q,{...ctx,fetch:boundedFetch}),new Promise((_,reject)=>{timer=setTimeout(()=>{controller.abort();reject(new Error("CATALOG_TIMEOUT"))},5500)})])}
   finally{clearTimeout(timer)}
 })));
 const unavailable=selected.filter((_,i)=>attempts[i].status==="rejected");
 if(unavailable.length===selected.length)throw new Error("CATALOG_LOOKUP_FAILED");
 const results=mergeCandidates(attempts.flatMap(a=>a.status==="fulfilled"?a.value.filter(Boolean).map(x=>structuredClone(x)):[]));
 return {results:opts.rank===false?results:direct?results.slice(0,8):rankSuggestions(query,results),unavailable,sources:selected};
}
module.exports={lookup,sourceAllowed,validId,directId,mergeCandidates,steamSearch,enabled};
