(function(root){
"use strict";
const uid=(n)=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const copy=x=>JSON.parse(JSON.stringify(x));
const owner="900000001",friend="900000002",pending="900000003";
function candidate(type,title,source,id,metadata={}){
 return {item_type:type,title,external_source:source,external_id:String(id),cover_url:null,metadata:{...metadata,catalog_ids:{[source]:String(id),...(metadata.catalog_ids||{})}}};
}
const catalog=[
 candidate("game","ROUTINE","rawg",50001,{released:"2025-12-04",catalog_ids:{rawg:"50001",igdb:"50002",steam:"606160"},alternative_titles:["Рутина"]}),
 candidate("game","Elden Ring","rawg",50003,{released:"2022-02-25",alternative_titles:["Элден Ринг"],genres:["Action","RPG"]}),
 candidate("game","Grand Theft Auto V","igdb",50004,{released:"2013-09-17",catalog_ids:{steam:"271590"},alternative_titles:["GTA 5","ГТА 5"]}),
 candidate("game","Grand Theft Auto VI","igdb",50005,{alternative_titles:["GTA 6","ГТА 6"]}),
 candidate("game","Portal 2","steam",620,{released:"2011-04-19"}),
 candidate("game","Hollow Knight: Silksong","steam",1030300,{alternative_titles:["Холлоу найт"]}),
 candidate("game","Silent Hill 2","rawg",50007,{released:"2024-10-08",alternative_titles:["Сайлент Хилл 2"]}),
 candidate("game","The Witcher 3: Wild Hunt","rawg",50008,{released:"2015-05-19",alternative_titles:["Ведьмак 3"]}),
 candidate("game","Cyberpunk 2077","rawg",50009,{released:"2020-12-10",alternative_titles:["Киберпанк"]}),
 candidate("game","Baldur’s Gate 3","igdb",50010,{released:"2023-08-03"}),
 candidate("game","Stardew Valley","rawg",50011,{released:"2016-02-26"}),
 candidate("movie","The Matrix","tmdb",603,{release_date:"1999-03-31",original_title:"Матрица",catalog_ids:{tmdb:"603",omdb:"tt0133093",wikidata:"Q83495"},kinopoisk_id:"301"}),
 // Additional distinct films are searchable in the fixture catalog only.
 candidate("movie","The Matrix Reloaded","tmdb",50021,{release_date:"2003-05-15",original_title:"Матрица: Перезагрузка",catalog_ids:{omdb:"tt0234215"}}),
 candidate("movie","The Matrix Revolutions","tmdb",50022,{release_date:"2003-11-05",original_title:"Матрица: Революция",catalog_ids:{omdb:"tt0242653"}}),
 candidate("movie","The Matrix Resurrections","tmdb",50023,{release_date:"2021-12-22",original_title:"Матрица: Воскрешение",catalog_ids:{omdb:"tt10838180"}}),
 candidate("movie","Dune: Part Two","tmdb",50013,{release_date:"2024-02-28",original_title:"Дюна: Часть вторая",catalog_ids:{omdb:"tt15239678"}}),
 candidate("movie","Interstellar","tmdb",157336,{release_date:"2014-11-05",original_title:"Интерстеллар",catalog_ids:{omdb:"tt0816692",wikidata:"Q13417189"}}),
 candidate("movie","Inception","omdb","tt1375666",{release_date:"2010-07-16",original_title:"Начало"}),
 candidate("movie","Blade Runner 2049","wikidata","Q21527036",{release_date:"2017-10-04",original_title:"Бегущий по лезвию 2049"}),
 candidate("movie","The Dark Knight","tmdb",155,{release_date:"2008-07-16",original_title:"Тёмный рыцарь"}),
 candidate("movie","Parasite","tmdb",496243,{release_date:"2019-05-30",original_title:"Паразиты"})
];
const seed=()=>({seq:1000,revision:0,flags:{catalog_v2:true,igdb:true,steam:true,omdb:true,wikidata:true},streamers:[
 {twitch_user_id:owner,twitch_login:"demo_owner",display_name:"DEMO OWNER",access_status:"approved",account_role:"owner"},
 {twitch_user_id:friend,twitch_login:"demo_streamer",display_name:"DEMO STREAMER",access_status:"approved",account_role:"streamer"},
 {twitch_user_id:pending,twitch_login:"demo_pending",display_name:"DEMO PENDING",access_status:"pending",account_role:"streamer"}],
 collections:{[owner]:[
 ...catalog.filter(c=>["rawg","tmdb"].includes(c.external_source)&&c.title!=="ROUTINE"&&!["50021","50022","50023"].includes(c.external_id)).map((c,i)=>({...copy(c),id:uid(i+1),twitch_user_id:owner,personal_rating:8+i%3,personal_comment:i===0?"Пример личного комментария.":null})),
 ...Array.from({length:53},(_,i)=>({id:uid(50+i),twitch_user_id:owner,item_type:"game",title:"Demo Game "+String(i+1).padStart(2,"0"),external_source:"manual",external_id:null,cover_url:null,metadata:{},personal_rating:null}))],
 [friend]:[{...copy(catalog[0]),id:uid(200),twitch_user_id:friend,personal_rating:9}],
 [pending]:[]},
 moderators:[{moderator_id:"900000011",display_name:"Demo Moderator",twitch_login:"demo_moderator"}],
 posts:Array.from({length:54},(_,i)=>({id:uid(400+i),title:i===0?"Добро пожаловать в Streamer Collection — ДЕМО":"Тестовый черновик "+(i+1),body:i===0?"This is a fictional local preview.\n━━━━━━━━━━━━━━\nЭто тестовая публикация. Ничего не отправляется в Telegram.":"Учебный текст. Только для локального тестирования.",status:i===0?"pending":(i%8===0?"published":"draft"),revision:"demo-"+i,created_at:new Date(Date.UTC(2026,11,29,0,i)).toISOString(),release_only:false,telegram_message_id:i%8===0?i:null}))
});
let s=seed();
const result=(data,status=200)=>({status,body:copy(data)});
const err=(code,status=400)=>result({error:code},status);
const nextId=()=>uid(++s.seq);
const allowed=source=>["rawg","tmdb","manual"].includes(source)||s.flags.catalog_v2&&s.flags[source]===true;
function getCatalog(type,q){
 const sourceRows=catalog.filter(x=>x.item_type===type).map(x=>{
   const ids=Object.fromEntries(Object.entries(x.metadata.catalog_ids).filter(([k])=>allowed(k)));
   const sources=Object.keys(ids);if(!sources.length)return null;
   const source=sources.includes(x.external_source)?x.external_source:sources[0];
   return {...copy(x),external_source:source,external_id:ids[source],metadata:{...x.metadata,catalog_ids:ids}};
 }).filter(Boolean);
 const m=q.match(/store\.steampowered\.com\/app\/(\d+)|^steam:(\d+)$/i),imdb=q.match(/tt\d{7,12}/i);
 if(m)return sourceRows.filter(x=>x.metadata.catalog_ids.steam===(m[1]||m[2]));
 if(imdb)return sourceRows.filter(x=>x.metadata.catalog_ids.omdb===imdb[0]||x.title==="The Matrix"&&imdb[0]==="tt0133093");
 const typed=/^(igdb|rawg|tmdb|wikidata):([a-z0-9]+)$/i.exec(q);
 if(typed)return sourceRows.filter(x=>x.metadata.catalog_ids[typed[1].toLowerCase()]===typed[2]);
 const steamLink=q.match(/^https:\/\/(?:www\.)?(?:igdb\.com|rawg\.io)\/games\/([a-z0-9-]+)\/?$/i);
 if(steamLink)return sourceRows.filter(x=>root.SCSearch.normalize(x.title)===root.SCSearch.normalize(steamLink[1]));
 const expanded=root.SCSearch.catalogQuery(q,type);
 return root.SCSearch.rankCatalogSuggestions(q,sourceRows,8,expanded);
}
function rowFor(item){return {id:item.id,title:item.title,sub:item.item_type==="game"?"Игра":"Фильм",cover:null,appid:null,tags:item.metadata?.genres||[],meta:item.metadata?.released||item.metadata?.release_date||"",desc:item.personal_comment||"",rating:(item.item_type==="game"?"Пройдено":"Просмотрено")+(item.personal_rating?" · Оценка: "+item.personal_rating:""),score:item.personal_rating??"—",original_title:item.metadata?.original_title,alternative_titles:item.metadata?.alternative_titles};}
function route(url,options={}){
 const u=new URL(String(url),"https://demo.invalid"),p=u.pathname,q=u.searchParams,method=String(options.method||"GET").toUpperCase();
 let b={};try{if(options.body)b=JSON.parse(options.body)}catch(_){return err("INVALID_JSON")}
 const target=q.get("collection_for")||q.get("moderator_for")||q.get("channel_id")||owner;
 const rows=s.collections[target]||[];
 if(p==="/api/me")return result({authenticated:true,user:{login:"demo_owner",mode:"streamer"},streamer:s.streamers[0],moderator_channels:[{...s.streamers[1]}]});
 if(p==="/api/extension-collection"){
  const games=rows.filter(x=>x.item_type==="game").map(rowFor),movies=rows.filter(x=>x.item_type==="movie").map(rowFor);
  return result(q.get("summary")==="1"?{counts:{games:games.length,movies:movies.length}}:{games,movies});
 }
 if(p==="/api/search")return result({results:getCatalog(q.get("type")||"game",q.get("q")||""),unavailable:[]});
 if(p==="/api/collection"){
  if(method==="GET")return result({items:rows});
  if(!s.collections[target])return err("NOT_FOUND",404);
  if(method==="POST"){
   if(!b.title?.trim())return err("INVALID_TITLE");
   if(rows.some(x=>root.SCSearch.sameCatalogItem(x,b)))return err("DUPLICATE",409);
   const item={...b,id:nextId(),twitch_user_id:target};rows.push(item);return result({item},201);
  }
  const i=rows.findIndex(x=>x.id===(q.get("id")||b.id));if(i<0)return err("NOT_FOUND",404);
  if(method==="DELETE"){rows.splice(i,1);return result({ok:true})}
  if(method==="PUT"){
   const before=rows[i],next={...before,...b,id:before.id,twitch_user_id:target};
   if(next.item_type!==before.item_type){next.external_source="manual";next.external_id=null;next.metadata={...(next.metadata||{})};delete next.metadata.catalog_ids;}
   if(rows.some((x,j)=>j!==i&&root.SCSearch.sameCatalogItem(x,next)))return err("DUPLICATE",409);
   rows[i]=next;return result({item:rows[i]});
  }
 }
 if(p==="/api/import"&&method==="POST"){
  const counts={added:0,updated:0,skipped:0,failed:0},results=[];
  for(const job of root.SCBulkImport.parseJobs(b.text,b.format)){
   const kind=job.type||b.default_type||"game",match=getCatalog(kind,job.name);
   const exact=match.find(x=>root.SCSearch.normalize(x.title)===root.SCSearch.normalize(job.name));
   const item=exact||(match.length===1?match[0]:null);
   if(!item){counts.failed++;results.push({title:job.name,status:"REVIEW",reason:"TITLE_NOT_FOUND",item_type:kind});continue}
   if(rows.some(x=>root.SCSearch.sameCatalogItem(x,item))){counts.skipped++;results.push({title:item.title,status:"SKIPPED"});continue}
   rows.push({...copy(item),id:nextId(),twitch_user_id:target});counts.added++;results.push({title:item.title,status:"ADDED"});
  }
  return result({...counts,results});
 }
 if(p==="/api/admin"){
  if(q.has("feature_controls")){
   const state={runtime:true,ready:true,revision:s.revision,providers:Object.entries(s.flags).map(([name,requested])=>({name,requested,available:true,enabled:requested&&(name==="catalog_v2"||s.flags.catalog_v2)}))};
   if(q.has("catalog_health"))state.health={fixture:true,monitoring:true,ready:true,limits:{enabled:true,ready:true,sources:Object.fromEntries(["rawg","igdb","tmdb","omdb","wikidata"].map(source=>[source,{window_ms:1000,max_starts:3,max_inflight:2,daily_budget:500,admitted_today:12,denied_today:1,cooldown_seconds:source==="omdb"?15:0}]))},sources:["rawg","igdb","steam","tmdb","omdb","wikidata"].map(source=>({source,available:true,active:["rawg","tmdb"].includes(source)||!!(s.flags.catalog_v2&&s.flags[source]),index_ready:source==="steam",attempts:12,successes:10,errors:1,timeouts:0,rate_limited:1,not_ready:0,cache_hits:18,average_ms:86,last_outcome:"ok",last_at:"2026-12-30T09:00:00Z"}))};
   return result(state);
  }
  if(q.has("moderators_for"))return result({moderators:s.moderators,activity:[]});
  if(method==="GET")return result({streamers:s.streamers,applications:s.streamers.filter(x=>x.access_status==="pending").map(x=>({...x,status:"pending"}))});
  if(b.action==="set_feature_control"){
   if(b.revision!==s.revision)return err("FEATURE_CONTROL_CONFLICT",409);
   if(!Object.hasOwn(s.flags,b.name))return err("INVALID_FEATURE_CONTROL");
   s.flags[b.name]=!!b.enabled;s.revision++;return result({ok:true});
  }
  if(b.action==="revoke_moderator"){s.moderators=s.moderators.filter(x=>x.moderator_id!==b.moderator_id);return result({ok:true})}
  if(b.action==="provision_twitch_reviewers")return result({reviewers:[]});
  const st=s.streamers.find(x=>x.twitch_user_id===b.twitch_user_id);
  if(st&&st.account_role!=="owner")st.access_status={approve:"approved",reject:"rejected",suspend:"suspended",revoke:"revoked"}[b.action]||st.access_status;
  return result({ok:true});
 }
 if(p==="/api/moderators"){
  if(method==="GET")return result({moderators:s.moderators});
  if(method==="POST"){s.moderators.push({moderator_id:String(++s.seq),display_name:b.login,twitch_login:b.login});return result({ok:true})}
  s.moderators=s.moderators.filter(x=>x.moderator_id!==q.get("moderator_id"));return result({ok:true});
 }
 if(p==="/api/media"){
  if(method==="GET"){const page=Number(q.get("page")||0),ordered=[...s.posts].reverse();return result({paired:true,connected:true,posts:ordered.slice(page*50,page*50+50),page,has_more:ordered.length>(page+1)*50})}
  if(b.action==="setup")return result({ok:true});
  if(b.action==="pair")return result({command:"/start DEMO_ONLY",expiresIn:600});
  if(b.action==="seed")return result({ok:true});
  if(b.action==="create"){const post={...b,id:nextId(),revision:"demo-"+s.seq,status:"draft",created_at:new Date().toISOString()};s.posts.push(post);return result({post})}
  const i=s.posts.findIndex(x=>x.id===b.id);if(i<0)return err("STALE_POST",409);
  if(b.action==="edit"){s.posts[i]={...s.posts[i],...b,revision:"demo-"+(++s.seq),status:"draft"};return result({post:s.posts[i]})}
  if(b.action==="request"){s.posts[i]={...s.posts[i],status:"pending",revision:"demo-"+(++s.seq)};return result({ok:true,post:s.posts[i]})}
 }
 if(p==="/api/logout")return result({ok:true});
 return err("DEMO_ROUTE_NOT_AVAILABLE",404);
}
root.SCDemoBackend={route,reset(){s=seed()},snapshot(){return copy(s)},owner};
})(globalThis);
