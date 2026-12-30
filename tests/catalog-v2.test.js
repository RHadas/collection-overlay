const test=require("node:test"),assert=require("node:assert/strict");
const {lookup,enabled,directId,mergeCandidates,steamSearch}=require("../lib/catalog-providers");
const {sameCatalogItem,filterItems}=require("../search-core");
const {enrichmentPatch}=require("../lib/import-enrich");
const reply=j=>({ok:true,json:async()=>j});
const error=()=>({ok:false,status:503});
const game=(source,id,title="Routine",metadata={})=>({item_type:"game",external_source:source,external_id:id,title,cover_url:null,metadata});
const gameEnv={RAWG_API_KEY:"fake",CATALOG_V2_ENABLED:"true",IGDB_ENABLED:"true",IGDB_CLIENT_ID:"fixture-id",IGDB_CLIENT_SECRET:"fixture-secret",STEAM_CATALOG_ENABLED:"true"};
const steamIndex=[{id:"606160",name:"ROUTINE",key:"routine"},{id:"123",name:"Routine 2",key:"routine 2"}];
test("optional catalogs require explicit activation, correct scope and credentials",()=>{
 assert.deepEqual(enabled("game",{...gameEnv,CATALOG_V2_ENABLED:"false"}),["rawg"]);
 assert.deepEqual(enabled("movie",{...gameEnv,TMDB_API_KEY:"fake"}),["tmdb"]);
 assert.deepEqual(directId("https://store.steampowered.com/app/606160/ROUTINE/"),{type:"game",source:"steam",id:"606160"});
 assert.equal(directId("https://store.steampowered.com.evil.example/app/606160/"),null);
 assert.equal(directId("https://someone@store.steampowered.com/app/606160"),null);
});
test("parallel RAWG/IGDB/Steam search combines linked identities and exact full date; preserves sequel",async()=>{
 const calls=[];
 const fetch=async (input,opts)=>{
  const u=new URL(input);calls.push(u.hostname);
  if(u.hostname==="id.twitch.tv")return reply({access_token:"fixture-token",expires_in:3600});
  if(u.hostname==="api.igdb.com"){
   assert.equal(opts.headers.Authorization,"Bearer fixture-token");
   return reply([{id:88,name:"ROUTINE",first_release_date:Date.parse("2025-12-04")/1000,genres:[{name:"Adventure"}],external_games:[{uid:"606160",url:"https://store.steampowered.com/app/606160/ROUTINE/"}]}]);
  }
  return reply({results:[{name:"Routine",id:12,released:"2025-12-04",genres:[]}]});
 };
 const r=await lookup("game","routine",{env:gameEnv,fetch,steamIndex});
 assert.equal(r.results.length,2);
 const x=r.results.find(x=>x.title==="Routine");
 assert.deepEqual(x.metadata.catalog_ids,{rawg:"12",igdb:"88",steam:"606160"});
 assert.equal(x.metadata.appid,"606160");
 assert.ok(!r.unavailable.length);
 assert.equal(calls.length,3);
 const second=await lookup("game","routine",{env:gameEnv,fetch,steamIndex});
 assert.equal(calls.length,3);assert.deepEqual(second,r);
});
test("one upstream failure is explicit; successful catalogs remain available and failed results retry",async()=>{
 let rawgCalls=0;
 const fetch=async input=>{rawgCalls++;return rawgCalls===1?error():reply({results:[{id:12,name:"Routine"}]})};
 const env={RAWG_API_KEY:"fake",CATALOG_V2_ENABLED:"true",STEAM_CATALOG_ENABLED:"true"};
 const a=await lookup("game","routine",{env,fetch,steamIndex});
 assert.deepEqual(a.unavailable,["rawg"]);assert.ok(a.results.some(x=>x.external_source==="steam"));
 const b=await lookup("game","routine",{env,fetch,steamIndex});assert.deepEqual(b.unavailable,[]);assert.equal(rawgCalls,2);
});
test("identical concurrent queries share a catalog request",async()=>{
 let calls=0;
 const fetch=async()=>{calls++;await new Promise(r=>setTimeout(r,25));return reply({results:[{id:1,name:"Game"}]})};
 const env={RAWG_API_KEY:"fake"};
 const result=await Promise.all(Array.from({length:10},()=>lookup("game","Game",{env,fetch})));
 assert.equal(calls,1);assert.equal(result[9].results[0].title,"Game");
});
test("direct Steam link uses allowed IDs and never fetches the user-supplied URL",async()=>{
 const fetch=async()=>{throw new Error("no network needed")};
 const env={CATALOG_V2_ENABLED:"true",STEAM_CATALOG_ENABLED:"true"};
 const result=await lookup("game","https://store.steampowered.com/app/606160/ROUTINE/",{env,fetch,steamIndex});
 assert.equal(result.results[0].external_id,"606160");
});
test("movie search stays in movie scope; Wikidata movie claims and OMDb IDs enrich a common entry",async()=>{
 const env={CATALOG_V2_ENABLED:"true",TMDB_API_KEY:"fake",OMDB_ENABLED:"true",OMDB_API_KEY:"fake",WIKIDATA_ENABLED:"true"};
 const fetch=async input=>{
  const u=new URL(input);if(u.hostname==="api.themoviedb.org"){
   assert.equal(u.searchParams.get("include_adult"),"false");
   return reply({results:[{id:10,title:"The Matrix",release_date:"1999-03-31",original_title:"The Matrix"},{id:2,title:"Invalid Adult",adult:true}]});
  }
  if(u.hostname==="www.omdbapi.com")return reply({Response:"True",Search:[{imdbID:"tt0133093",Title:"The Matrix",Type:"movie",Year:"1999",Poster:"https://untrusted.example/test.jpg"},{imdbID:"tt1234567",Title:"The Series",Type:"series"}]});
  const claim=v=>[{mainsnak:{datavalue:{value:v}}}];
  if(u.searchParams.get("action")==="wbsearchentities")return reply({search:[{id:"Q1"},{id:"Q2"}]});
  return reply({entities:{Q1:{id:"Q1",labels:{en:{value:"The Matrix"}},claims:{P31:claim({id:"Q11424"}),P345:claim("tt0133093"),P2603:claim("301"),P577:claim({precision:11,time:"+1999-03-31T00:00:00Z"})}},Q2:{id:"Q2",labels:{en:{value:"Wrong person"}},claims:{P31:claim({id:"Q5"})}}}});
 };
 const r=await lookup("movie","The Matrix",{env,fetch});
 // A bridge item can link two previously separate groups; it must not be blindly
 // merged if either group contains a conflicting identifier.
 const all=r.results;assert.equal(all.length,1);assert.deepEqual(all[0].metadata.catalog_ids,{tmdb:"10",omdb:"tt0133093",wikidata:"Q1"});
 assert.equal(all.some(x=>x.title==="Wrong person"||x.title==="Invalid Adult"||x.title==="The Series"),false);
 assert.equal(all.every(x=>x.item_type==="movie"),true);
 assert.equal(all.some(x=>x.metadata.catalog_ids.omdb==="tt0133093"),true);
 assert.equal(all[0].metadata.kinopoisk_id,"301");
 assert.equal(all.some(x=>x.cover_url==="https://untrusted.example/test.jpg"),false);
});
test("IMDb URL resolves through official TMDB find endpoint, not IMDb scraping",async()=>{
 const env={TMDB_API_KEY:"fake"},fetch=async input=>{
  const u=new URL(input);assert.equal(u.hostname,"api.themoviedb.org");assert.equal(u.pathname,"/3/find/tt0133093");assert.equal(u.searchParams.get("external_source"),"imdb_id");
  return reply({movie_results:[{id:603,title:"The Matrix"}]});
 };
 const r=await lookup("movie","https://www.imdb.com/title/tt0133093/",{env,fetch});
 assert.equal(r.results[0].external_id,"603");assert.equal(r.results[0].metadata.catalog_ids.omdb,"tt0133093");
});
test("does not collapse conflicting IDs, remakes, or game/movie types",()=>{
 const a=game("rawg","1","Routine",{released:"2025-12-04",catalog_ids:{steam:"606160"}});
 const b=game("igdb","2","Routine",{released:"2025-12-04",catalog_ids:{steam:"999"}});
 assert.equal(sameCatalogItem(a,b),false);
 assert.equal(sameCatalogItem(a,game("igdb","3","Routine",{released:"1995-01-01"})),false);
 assert.equal(sameCatalogItem(a,{...a,item_type:"movie"}),false);
 assert.equal(sameCatalogItem(a,game("rawg","4","Routine",{released:"2025-12-04"})),false);
 assert.equal(mergeCandidates([a,b]).length,2);
});
test("catalog enrichment keeps primary identity and personal reviews, merges verified IDs",()=>{
 const old={...game("rawg","12","Routine",{released:"2025-12-04",catalog_ids:{rawg:"12"}}),personal_rating:10,personal_comment:"my review"};
 const incoming=game("igdb","88","ROUTINE",{released:"2025-12-04",catalog_ids:{igdb:"88",steam:"606160"},genres:["Horror"]});
 const patch=enrichmentPatch(old,incoming);
 assert.equal(patch.external_source,undefined);assert.equal(patch.personal_rating,undefined);assert.equal(patch.personal_comment,undefined);
 assert.deepEqual(patch.metadata.catalog_ids,{rawg:"12",igdb:"88",steam:"606160"});
});
test("local search indexes alternate titles without losing game/film type",()=>{
 const x=game("igdb","88","ROUTINE",{alternative_titles:["Рутина"]});
 assert.deepEqual(filterItems([x],"рутина"),[x]);
 assert.deepEqual(steamSearch(steamIndex,"https://store.steampowered.com/app/606160/"),[steamIndex[0]]);
});

test("bare IMDb ID and explicit Steam ID use fixed provider routes",()=>{
 assert.deepEqual(directId("tt0133093"),{type:"movie",source:"omdb",id:"tt0133093"});
 assert.deepEqual(directId("steam:606160"),{type:"game",source:"steam",id:"606160"});
 assert.equal(directId("606160"),null);
});
test("manual same-title different year stays separate",()=>{
 const a=game("manual",null,"Routine",{year:"1995"});
 const b=game("rawg","12","Routine",{released:"2025-12-04"});
 assert.equal(sameCatalogItem(a,b),false);
});
test("hundred concurrent catalog lookups coalesce and preserve response isolation",async()=>{
 let calls=0;const fetch=async()=>{calls++;await new Promise(r=>setTimeout(r,10));return reply({results:[{name:"Routine",id:12,released:"2025-12-04"}]})};
 const options={env:{RAWG_API_KEY:"fixture"},fetch};
 const rows=await Promise.all(Array.from({length:100},()=>lookup("game","routine",options)));
 assert.equal(calls,1);
 rows[0].results[0].metadata.catalog_ids.rawg="99";
 assert.equal(rows[1].results[0].metadata.catalog_ids.rawg,"12");
 await lookup("game","routine",{...options,env:{RAWG_API_KEY:"rotated"}});
 assert.equal(calls,2);
});

test("explicit catalog IDs and approved URLs never fetch arbitrary hosts",async()=>{
 const calls=[];
 const fetch=async (input,opts)=>{const u=new URL(input);calls.push([u.hostname,u.pathname]);
  if(u.hostname==="id.twitch.tv")return reply({access_token:"direct-token",expires_in:3600});
  if(u.hostname==="api.igdb.com"){assert.match(opts.body,/where slug = "routine"/);return reply([{id:88,slug:"routine",name:"ROUTINE"}]);}
  if(u.hostname==="api.rawg.io"){assert.equal(u.pathname,"/api/games/routine");return reply({id:12,slug:"routine",name:"ROUTINE"});}
  if(u.hostname==="api.themoviedb.org"){assert.equal(u.pathname,"/3/movie/603");return reply({id:603,title:"The Matrix",adult:false});}
  if(u.hostname==="www.wikidata.org"){assert.equal(u.searchParams.get("ids"),"Q123");return reply({entities:{Q123:{id:"Q123",labels:{en:{value:"The Matrix"}},claims:{P31:[{mainsnak:{datavalue:{value:{id:"Q11424"}}}}]}}}});}
  throw Error("unexpected host");};
 const env={...gameEnv,TMDB_API_KEY:"fixture",WIKIDATA_ENABLED:"true"};
 for(const [type,query,source,id] of [["game","https://www.igdb.com/games/routine","igdb","88"],["game","https://rawg.io/games/routine","rawg","12"],["movie","https://www.themoviedb.org/movie/603-the-matrix","tmdb","603"],["movie","wikidata:Q123","wikidata","Q123"]]){
  const r=await lookup(type,query,{env,fetch,steamIndex});assert.equal(r.results.length,1);assert.equal(r.results[0].external_source,source);assert.equal(r.results[0].external_id,id);
 }
 assert.equal(calls.length,5);
 assert.equal((await lookup("movie","igdb:88",{env,fetch})).results.length,0);
 assert.equal(directId("https://igdb.com.evil.example/games/routine"),null);
 assert.equal(directId("https://igdb.com/games/a%22%3B"),null);
});
test("IGDB external ID must agree with the exact Steam URL AND UID",async()=>{
 const env={...gameEnv,RAWG_API_KEY:"",STEAM_CATALOG_ENABLED:"false"};let games=0;
 const fetch=async (input)=>{const u=new URL(input);if(u.hostname==="id.twitch.tv")return reply({access_token:"direct-fixture",expires_in:3600});
  if(u.pathname.endsWith("external_games"))return reply([{game:88,uid:"999",url:"https://store.steampowered.com/app/606160/"}]);games++;return reply([{id:88,name:"Wrong"}]);};
 const r=await lookup("game","steam:606160",{env,fetch});assert.equal(r.results.length,0);assert.equal(games,0);
});
test("oversized HTTP body is rejected before parsing, and failed cache entries retry",async()=>{
 let calls=0;const fetch=async()=>{calls++;return calls===1?new Response("x".repeat(2*1024*1024+1),{status:200}):new Response(JSON.stringify({results:[{name:"Routine",id:12}]}));};
 const opts={env:{RAWG_API_KEY:"fixture"},fetch};await assert.rejects(lookup("game","Routine",opts),/CATALOG_LOOKUP_FAILED/);
 assert.equal((await lookup("game","Routine",opts)).results[0].external_id,"12");assert.equal(calls,2);
});
test("unknown scripts are not stripped to the same numeric title; enrichment vetoes conflicting IDs and years",()=>{
 const a=game("rawg","12","日本語 2025",{released:"2025-01-01"});
 const b=game("igdb","88","韓国語 2025",{released:"2025-01-01"});
 assert.equal(sameCatalogItem(a,b),false);
 assert.deepEqual(enrichmentPatch(game("manual",null,"GTA 5",{year:"1995"}),game("rawg","12","Grand Theft Auto V",{released:"2013-09-17"})),{});
 assert.deepEqual(enrichmentPatch(game("rawg","12","Routine",{catalog_ids:{steam:"1"}}),game("rawg","12","Routine",{catalog_ids:{steam:"2",igdb:"88"}})),{});
});
test("runtime control rows with missing or malformed switches are not ready",async()=>{
 const {validFlags,inspectControls}=require("../lib/feature-controls");
 assert.equal(validFlags({catalog_v2:true,igdb:true}),false);
 const db={from(){return {select(){return this},eq(){return this},async maybeSingle(){return {data:{revision:1,enabled:{catalog_v2:true,igdb:true}}}}}}};
 assert.equal((await inspectControls(db,{...gameEnv,CATALOG_RUNTIME_CONTROLS:"true"})).ready,false);
});
test("server search rejects irrelevant provider hits while preserving distinct Matrix films",async()=>{
 const fetch=async()=>reply({results:[{id:155,title:"The Dark Knight",original_title:"The Dark Knight"},{id:604,title:"The Matrix Reloaded",original_title:"The Matrix Reloaded",release_date:"2003-05-15"},{id:603,title:"The Matrix",original_title:"The Matrix",release_date:"1999-03-31"}]});
 const env={TMDB_API_KEY:"fixture"};
 for(const q of ["matrix","матрица","matirx","The Matrix"]){
  const r=await lookup("movie",q,{env,fetch});
  assert.deepEqual(r.results.map(x=>x.external_id),["603","604"],q);
 }
 assert.deepEqual((await lookup("movie","unrelatedzzz",{env,fetch})).results,[]);
 // Import confidence logic still receives raw candidates, not UI suggestions.
 assert.equal((await lookup("movie","unrelatedzzz",{env,fetch,rank:false})).results.length,3);
});
test("OMDb direct IMDb lookup rejects a different provider identity",async()=>{
 const fetch=async()=>reply({Response:"True",Type:"movie",imdbID:"tt1234567",Title:"The Matrix"});
 await assert.rejects(lookup("movie","tt0133093",{env:{CATALOG_V2_ENABLED:"true",OMDB_ENABLED:"true",OMDB_API_KEY:"fixture"},fetch}),/CATALOG_LOOKUP_FAILED/);
});
test("IGDB refuses empty access token without calling downstream",async()=>{
 let calls=0;
 const fetch=async()=>{calls++;return reply({access_token:"",expires_in:3600})};
 await assert.rejects(lookup("game","routine",{env:{CATALOG_V2_ENABLED:"true",IGDB_ENABLED:"true",IGDB_CLIENT_ID:"fixture",IGDB_CLIENT_SECRET:"fixture"},fetch}),/CATALOG_LOOKUP_FAILED/);
 assert.equal(calls,1);
});
