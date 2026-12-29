// Run only after Steam data-use terms have been checked. Server-private artifact.
// No automatic network calls during build or request path.
const fs=require("node:fs/promises"),path=require("node:path");
async function main(){
 const key=process.env.STEAM_WEB_API_KEY;
 if(!key)throw new Error("STEAM_WEB_API_KEY is required");
 const apps=new Map();let cursor=0;
 for(let page=0;page<1000;page++){
  const u=new URL("https://partner.steam-api.com/IStoreService/GetAppList/v1/");
  u.searchParams.set("key",key);
  u.searchParams.set("input_json",JSON.stringify({include_games:true,include_dlc:false,include_software:false,include_videos:false,include_hardware:false,max_results:10000,last_appid:cursor}));
  const r=await fetch(u,{redirect:"error",signal:AbortSignal.timeout(20000)});
  if(!r.ok)throw new Error("STEAM_API_HTTP_"+r.status);
  const j=(await r.json()).response;if(!Array.isArray(j?.apps))throw new Error("INVALID_STEAM_RESPONSE");
  for(const a of j.apps)if(Number.isSafeInteger(a.appid)&&a.appid>0&&typeof a.name==="string"&&a.name.trim())apps.set(a.appid,{appid:a.appid,name:a.name.slice(0,200)});
  if(!j.have_more_results){
   if(!apps.size)throw new Error("EMPTY_STEAM_CATALOG");
   const file=path.join(__dirname,"../lib/steam-catalog.json");
   await fs.writeFile(file+".tmp",JSON.stringify([...apps.values()]),{mode:0o600});await fs.rename(file+".tmp",file);
   console.log("Steam catalog indexed:",apps.size);return;
  }
  if(!Number.isSafeInteger(j.last_appid)||j.last_appid<=cursor)throw new Error("INVALID_STEAM_CURSOR");
  cursor=j.last_appid;
  await new Promise(resolve=>setTimeout(resolve,500));
 }
 throw new Error("STEAM_PAGE_LIMIT");
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
