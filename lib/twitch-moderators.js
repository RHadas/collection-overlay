const MODERATOR_SCOPE = "user:read:moderated_channels";
let appToken = null;
let tokenRequest = null;

async function getAppToken() {
  if (appToken && appToken.expires > Date.now() + 60000) return appToken.value;
  if (!tokenRequest) tokenRequest = (async () => {
    const response = await fetch("https://id.twitch.tv/oauth2/token", {
      method: "POST",
      headers: {"Content-Type":"application/x-www-form-urlencoded"},
      body: new URLSearchParams({client_id:process.env.TWITCH_CLIENT_ID || "",client_secret:process.env.TWITCH_CLIENT_SECRET || "",grant_type:"client_credentials"}),
      signal: AbortSignal.timeout(6000)
    });
    if (!response.ok) throw new Error("TWITCH_VERIFICATION_UNAVAILABLE");
    const j = await response.json();
    if (typeof j.access_token !== "string" || !j.access_token || !Number.isFinite(j.expires_in)) throw new Error("TWITCH_VERIFICATION_UNAVAILABLE");
    appToken={value:j.access_token,expires:Date.now()+j.expires_in*1000};
    return appToken.value;
  })().finally(()=>{tokenRequest=null;});
  return tokenRequest;
}
async function helix(path, params, consentRequired=false) {
  try {
    const url=new URL("https://api.twitch.tv/helix/"+path);
    for(const [key,value] of Object.entries(params))url.searchParams.set(key,value);
    const token=await getAppToken();
    const response=await fetch(url,{headers:{"Client-Id":process.env.TWITCH_CLIENT_ID,"Authorization":"Bearer "+token},signal:AbortSignal.timeout(6000)});
    if(response.status===401){appToken=null;if(consentRequired)throw new Error("MODERATOR_LOGIN_REQUIRED");}
    if(!response.ok)throw new Error("TWITCH_VERIFICATION_UNAVAILABLE");
    const j=await response.json();
    if(!Array.isArray(j.data))throw new Error("TWITCH_VERIFICATION_UNAVAILABLE");
    return j;
  } catch(e) {
    if(e.message==="MODERATOR_LOGIN_REQUIRED")throw e;
    throw new Error("TWITCH_VERIFICATION_UNAVAILABLE");
  }
}
async function resolveModeratorLogin(login) {
  const clean=typeof login==="string"?login.trim().replace(/^@/,"").toLowerCase():"";
  if(!/^[a-z0-9_]{1,25}$/.test(clean))throw new Error("INVALID_TWITCH_LOGIN");
  const {data}=await helix("users",{login:clean});
  const u=data.find(x=>x.login?.toLowerCase()===clean && /^\d{1,32}$/.test(x.id));
  if(!u)throw new Error("TWITCH_USER_NOT_FOUND");
  return {id:u.id,login:u.login,display_name:u.display_name||u.login};
}
// Twitch permits an app access token here only after the user granted the
// read-only moderated-channels scope. Never trust a client-supplied mod flag.
async function moderatedChannels(userId, wantedIds) {
  const wanted=new Set(wantedIds.map(String)), found=new Set();
  if(!wanted.size)return found;
  let cursor="",seen=new Set();
  for(let page=0;page<20;page++){
    const j=await helix("moderation/channels",{user_id:userId,first:"100",...(cursor?{after:cursor}:{})},true);
    for(const x of j.data)if(wanted.has(x.broadcaster_id))found.add(x.broadcaster_id);
    if(found.size===wanted.size || !j.pagination?.cursor)return found;
    cursor=j.pagination.cursor;
    if(seen.has(cursor))throw new Error("TWITCH_VERIFICATION_UNAVAILABLE");
    seen.add(cursor);
  }
  throw new Error("TWITCH_VERIFICATION_UNAVAILABLE");
}
module.exports={MODERATOR_SCOPE,resolveModeratorLogin,moderatedChannels};
