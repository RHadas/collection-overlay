// Explicit low-volume contract check. No Supabase, deployed service, production
// environment defaults, or user input. Do not configure production credentials.
const {lookup}=require("../lib/catalog-providers");
const {fetchPage}=require("../lib/steam-catalog-api");
const {normalize}=require("../search-core");
const {collector}=require("../lib/catalog-health");
const specs={
 rawg:{type:"game",q:"https://rawg.io/games/routine",keys:["RAWG_API_KEY"],expect:x=>/routine/i.test(x.title)},
 igdb:{type:"game",q:"https://www.igdb.com/games/routine",keys:["IGDB_CLIENT_ID","IGDB_CLIENT_SECRET"],flag:"IGDB_ENABLED",expect:x=>/routine/i.test(x.title)},
 steam:{type:"game",q:"steam:606160",keys:["STEAM_WEB_API_KEY"],flag:"STEAM_CATALOG_ENABLED",expect:x=>x.external_id==="606160"},
 tmdb:{type:"movie",q:"https://www.imdb.com/title/tt0133093/",keys:["TMDB_API_KEY"],expect:x=>x.external_id==="603"},
 omdb:{type:"movie",q:"tt0133093",keys:["OMDB_API_KEY"],flag:"OMDB_ENABLED",expect:x=>x.external_id==="tt0133093"},
 wikidata:{type:"movie",q:"wikidata:Q83495",keys:[],flag:"WIKIDATA_ENABLED",expect:x=>x.metadata.catalog_ids.omdb==="tt0133093"&&x.metadata.catalog_ids.tmdb==="603"&&/matrix/i.test(x.title)},
 "wikidata-search":{type:"movie",q:"Матрица",keys:[],flag:"WIKIDATA_ENABLED",expect:x=>x.metadata.catalog_ids.omdb==="tt0133093"&&x.metadata.catalog_ids.tmdb==="603"&&/matrix|матрица/i.test(x.title)},
 "rawg-search":{type:"game",q:"Routine",keys:["RAWG_API_KEY"],expect:x=>/^routine$/i.test(x.title)},
 "igdb-search":{type:"game",q:"Routine",keys:["IGDB_CLIENT_ID","IGDB_CLIENT_SECRET"],flag:"IGDB_ENABLED",expect:x=>/^routine$/i.test(x.title)},
 "steam-search":{type:"game",q:"Routine",keys:["STEAM_WEB_API_KEY"],flag:"STEAM_CATALOG_ENABLED",expect:x=>x.external_id==="606160"},
 "tmdb-search":{type:"movie",q:"Матрица",keys:["TMDB_API_KEY"],expect:x=>x.external_id==="603"},
 "omdb-search":{type:"movie",q:"The Matrix",keys:["OMDB_API_KEY"],flag:"OMDB_ENABLED",expect:x=>x.external_id==="tt0133093"}
};
async function smoke(source,inputEnv=process.env,fetch=global.fetch){
 const spec=specs[source];if(!spec||!Object.hasOwn(specs,source))throw new Error("UNKNOWN_PROVIDER");
 if(inputEnv.SC_TEST_LIVE_CATALOG!=="yes")return {source,status:"not_authorized"};
 const env={CATALOG_V2_ENABLED:"true"};if(spec.flag)env[spec.flag]="true";
 for(const key of spec.keys){const v=inputEnv["SC_TEST_"+key];if(!v)return{source,status:"missing_test_credential"};env[key]=v;}
 const health=collector();let calls=0,diagnostics;
 const boundedFetch=async(url,opts)=>{if(++calls>4)throw new Error("REQUEST_BUDGET_EXCEEDED");return fetch(url,opts)};
 try{
  let steamIndex;
  if(source==="steam"||source==="steam-search"){
   const page=await fetchPage(env.STEAM_WEB_API_KEY,606159,100,boundedFetch);
   steamIndex=page.apps.map(a=>({id:String(a.appid),name:a.name,key:normalize(a.name)}));
  }
  const result=await lookup(spec.type,spec.q,{env,fetch:boundedFetch,steamIndex,health,diagnostics:source==="wikidata"?value=>{diagnostics=value}:undefined});
  const pass=result.results.some(spec.expect)&&!result.unavailable.length;
  return {source,status:pass?"pass":"contract_mismatch",requests:calls,...(!pass&&diagnostics?{diagnostics}:{})};
 }catch(e){return {source,status:"failed",requests:calls,outcome:health.snapshot()[0]?.last_outcome||require("../lib/catalog-health").outcome(e)}}
}
if(require.main===module){
 const source=process.argv[2];if(!Object.hasOwn(specs,source||"")){console.error("Specify one of: "+Object.keys(specs).join(", "));process.exitCode=2;}
 else smoke(source).then(result=>{console.log(JSON.stringify(result));if(result.status!=="pass")process.exitCode=1;}).catch(()=>{console.error("Smoke failed");process.exitCode=1});
}
module.exports={smoke};
