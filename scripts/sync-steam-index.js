// Run only after Steam data-use terms have been checked. Server-private artifact.
// No automatic network calls during build or request path.
"use strict";
const fs=require("node:fs/promises"),path=require("node:path"),crypto=require("node:crypto");
const {fetchPage}=require("../lib/steam-catalog-api");
const {MAX_ROWS,MAX_BYTES,validateRows}=require("../lib/steam-index-format");
async function syncSteamIndex({
 env=process.env,target=path.join(__dirname,"../lib/steam-catalog.json"),
 fetcher=global.fetch,pause=ms=>new Promise(resolve=>setTimeout(resolve,ms)),
 pageSize=1000,maxPages=1000,maxRows=MAX_ROWS,maxBytes=MAX_BYTES
}={}){
 if(env.SC_ALLOW_STEAM_INDEX_SYNC!=="yes"||env.SC_STEAM_STORAGE_PERMISSION!=="confirmed")throw new Error("STEAM_INDEX_SYNC_NOT_AUTHORIZED");
 const key=env.STEAM_WEB_API_KEY;if(!key)throw new Error("STEAM_KEY_REQUIRED");
 if(!Number.isSafeInteger(pageSize)||pageSize<1||pageSize>1000||!Number.isSafeInteger(maxPages)||maxPages<1||maxPages>1000||
    !Number.isSafeInteger(maxRows)||maxRows<1||maxRows>MAX_ROWS||!Number.isSafeInteger(maxBytes)||maxBytes<2||maxBytes>MAX_BYTES)throw new Error("INVALID_STEAM_LIMIT");
 const apps=[];let cursor=0,bytes=2,skipped=0,rawCount=0;
 for(let page=0;page<maxPages;page++){
  const j=await fetchPage(key,cursor,pageSize,fetcher,{strict:true});
  skipped+=j.skipped;rawCount+=j.rawCount;
  for(const a of j.apps){
   bytes+=Buffer.byteLength(JSON.stringify(a))+(apps.length?1:0);
   if(apps.length>=maxRows||bytes>maxBytes)throw new Error("STEAM_INDEX_LIMIT");
   apps.push(a);
  }
  if(!j.more){
   validateRows(apps);
   const payload=JSON.stringify(apps);
   if(Buffer.byteLength(payload)!==bytes)throw new Error("STEAM_INDEX_SIZE_MISMATCH");
   const sha256=crypto.createHash("sha256").update(payload).digest("hex");
   // Unique temporary directory on the same filesystem. The prior valid
   // artifact remains byte-for-byte unchanged if any page or write fails.
   const dir=await fs.mkdtemp(path.join(path.dirname(target),".steam-catalog-"));
   try{
    const temp=path.join(dir,"index.json");
    await fs.writeFile(temp,payload,{mode:0o600,flag:"wx"});
    await fs.rename(temp,target);
   }finally{await fs.rm(dir,{recursive:true,force:true})}
   return {complete:true,pages:page+1,rows:apps.length,rawCount,skipped,bytes,sha256};
  }
  cursor=j.cursor;
  if(page+1<maxPages)await pause(500);
 }
 throw new Error("STEAM_PAGE_LIMIT");
}
if(require.main===module){
 syncSteamIndex().then(report=>console.log(JSON.stringify(report))).catch(e=>{console.error("Steam index sync failed:",/^[A-Z_]+$/.test(e.message)?e.message:"REQUEST_FAILED");process.exitCode=1});
}
module.exports={syncSteamIndex};
