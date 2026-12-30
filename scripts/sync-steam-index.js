// Run only after Steam data-use terms have been checked. Server-private artifact.
// No automatic network calls during build or request path.
const fs=require("node:fs/promises"),path=require("node:path");
async function main(){
 const key=process.env.STEAM_WEB_API_KEY;
 if(process.env.SC_ALLOW_STEAM_INDEX_SYNC!=="yes")throw new Error("STEAM_INDEX_SYNC_NOT_AUTHORIZED");
 if(!key)throw new Error("STEAM_WEB_API_KEY is required");
 const apps=new Map();let cursor=0;
 for(let page=0;page<1000;page++){
  const j=await require("../lib/steam-catalog-api").fetchPage(key,cursor,1000);
  for(const a of j.apps)apps.set(a.appid,a);
  if(!j.more){
   if(!apps.size)throw new Error("EMPTY_STEAM_CATALOG");
   const file=path.join(__dirname,"../lib/steam-catalog.json");
   await fs.writeFile(file+".tmp",JSON.stringify([...apps.values()]),{mode:0o600});await fs.rename(file+".tmp",file);
   console.log("Steam catalog indexed:",apps.size);return;
  }
  cursor=j.cursor;
  await new Promise(resolve=>setTimeout(resolve,500));
 }
 throw new Error("STEAM_PAGE_LIMIT");
}
main().catch(e=>{console.error("Steam index sync failed:",/^[A-Z_]+$/.test(e.message)?e.message:"REQUEST_FAILED");process.exitCode=1});
