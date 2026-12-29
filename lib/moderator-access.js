const { getSession, send } = require("./server");
const twitch = require("./twitch-moderators");
const idValid=id=>typeof id==="string"&&/^\d{1,32}$/.test(id);

async function grantExists(db, actor, channel){
  const [grant,owner]=await Promise.all([
    db.from("collection_moderators").select("channel_id,moderator_id").eq("channel_id",channel).eq("moderator_id",actor).maybeSingle(),
    db.from("streamers").select("twitch_user_id,access_status").eq("twitch_user_id",channel).maybeSingle()
  ]);
  if(grant.error||owner.error)throw new Error("DATABASE_ERROR");
  return !!grant.data&&owner.data?.access_status==="approved";
}
function reportAccessError(res,error){
  const message=error.message;
  if(["MODERATOR_LOGIN_REQUIRED","MODERATOR_ACCESS_DENIED","NOT_CHANNEL_MODERATOR"].includes(message))return send(res,403,{error:message});
  return send(res,message==="DATABASE_ERROR"?500:503,{error:message==="DATABASE_ERROR"?message:"TWITCH_VERIFICATION_UNAVAILABLE"});
}
async function requireModeratorScope(req,res,db,channel){
  const session=getSession(req);
  if(!session){send(res,401,{error:"AUTH_REQUIRED"});return null;}
  if(!idValid(channel)||channel===session.sub){send(res,400,{error:"INVALID_STREAMER_ID"});return null;}
  try{
    if(!await grantExists(db,session.sub,channel))throw new Error("MODERATOR_ACCESS_DENIED");
    const found=await twitch.moderatedChannels(session.sub,[channel]);
    if(!found.has(channel))throw new Error("NOT_CHANNEL_MODERATOR");
    // Recheck local grant after network request.
    if(!await grantExists(db,session.sub,channel))throw new Error("MODERATOR_ACCESS_DENIED");
    return {session,collectionId:channel,moderator:true,delegated:false};
  }catch(error){reportAccessError(res,error);return null;}
}
async function listModeratorChannels(db,userId){
  const {data,error}=await db.from("collection_moderators")
    .select("channel_id,streamers!collection_moderators_channel_id_fkey(twitch_user_id,twitch_login,display_name,access_status)")
    .eq("moderator_id",userId);
  if(error)throw new Error("DATABASE_ERROR");
  const channels=(data||[]).map(x=>x.streamers).filter(x=>x?.access_status==="approved");
  if(!channels.length)return [];
  const found=await twitch.moderatedChannels(userId,channels.map(x=>x.twitch_user_id));
  return channels.filter(x=>found.has(x.twitch_user_id)).map(({twitch_user_id,twitch_login,display_name})=>({twitch_user_id,twitch_login,display_name}));
}
// Database transaction rechecks and locks assignment and channel status at
// mutation time, including lengthy bulk imports. Actor comes from signed session.
async function moderatorWrite(db,auth,action,id,values){
  const {data,error}=await db.rpc("moderator_collection_write",{
    p_channel_id:auth.collectionId,p_moderator_id:auth.session.sub,
    p_action:action,p_item_id:id||null,p_values:values||{}
  });
  return {data,error};
}
module.exports={idValid,grantExists,reportAccessError,requireModeratorScope,listModeratorChannels,moderatorWrite};
