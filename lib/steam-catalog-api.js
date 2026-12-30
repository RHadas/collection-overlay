// Official public IStoreService (server-only; registered Web API key). Never return or print the credential URL.
const {json}=require("./catalog-providers");
async function fetchPage(key,cursor=0,maxResults=1000,fetcher=global.fetch,{strict=false}={}){
 if(!key||!Number.isSafeInteger(cursor)||cursor<0||cursor>4294967295||!Number.isSafeInteger(maxResults)||maxResults<1||maxResults>10000)throw new Error("INVALID_STEAM_REQUEST");
 const u=new URL("https://api.steampowered.com/IStoreService/GetAppList/v1/");
 u.searchParams.set("key",key);
 u.searchParams.set("input_json",JSON.stringify({include_games:true,include_dlc:false,include_software:false,include_videos:false,include_hardware:false,max_results:maxResults,last_appid:cursor}));
 const payload=await json(fetcher,u);
 const page=payload?.response;
 if(!Array.isArray(page?.apps)||page.apps.length>maxResults||(page.have_more_results!==undefined&&typeof page.have_more_results!=="boolean"))throw new Error("INVALID_STEAM_RESPONSE");
 if(page.have_more_results&&(!Number.isSafeInteger(page.last_appid)||page.last_appid<=cursor||page.last_appid>4294967295))throw new Error("INVALID_STEAM_CURSOR");
 // One-page probes may ignore malformed rows. Full index construction must
 // not advance through an untrustworthy cursor or silently skip a broken page.
 if(strict){
  let previous=cursor;
  for(const a of page.apps){
   if(!Number.isSafeInteger(a?.appid)||a.appid<=previous||a.appid>4294967295||(a.name!=null&&typeof a.name!=="string"))throw new Error("INVALID_STEAM_ORDER");
   previous=a.appid;
  }
  if(page.have_more_results&&(!page.apps.length||page.last_appid!==previous))throw new Error("INVALID_STEAM_CURSOR");
  if(page.apps.length===maxResults&&page.have_more_results===undefined)throw new Error("STEAM_AMBIGUOUS_TERMINATION");
 }
 const apps=page.apps.filter(a=>Number.isSafeInteger(a?.appid)&&a.appid>cursor&&a.appid<=4294967295&&typeof a.name==="string"&&a.name.trim()).map(a=>({appid:a.appid,name:a.name.slice(0,200)}));
 return {apps,more:page.have_more_results===true,cursor:page.last_appid,...(strict?{rawCount:page.apps.length,skipped:page.apps.length-apps.length}:{})};
}
module.exports={fetchPage};
