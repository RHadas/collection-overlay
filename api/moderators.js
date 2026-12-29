const {getSupabase,send,getSession,requireUser,requireSameOrigin,checkRateLimit,method}=require("../lib/server");
const {resolveModeratorLogin,moderatedChannels}=require("../lib/twitch-moderators");
const {idValid,reportAccessError}=require("../lib/moderator-access");

module.exports=async function handler(req,res){
  if(!method(req,res,["GET","POST","DELETE"]))return;
  if(req.method!=="GET"&&!requireSameOrigin(req,res))return;
  const db=getSupabase(),session=getSession(req);
  if(!(await checkRateLimit(req,res,db,"moderator_team",req.method==="GET"?60:20,60,session?.sub)))return;
  const auth=await requireUser(req,res,db);if(!auth)return;
  const channel=auth.session.sub;
  try{
    if(req.method==="GET"){
      const {data,error}=await db.from("collection_moderators").select("moderator_id,twitch_login,display_name,granted_at").eq("channel_id",channel).order("granted_at");
      if(error)throw new Error("DATABASE_ERROR");
      return send(res,200,{moderators:data||[]});
    }
    if(req.method==="DELETE"){
      const id=req.query?.moderator_id;
      if(!idValid(id))return send(res,400,{error:"INVALID_TWITCH_USER"});
      const {error}=await db.from("collection_moderators").delete().eq("channel_id",channel).eq("moderator_id",id);
      if(error)throw new Error("DATABASE_ERROR");
      return send(res,200,{ok:true});
    }
    const user=await resolveModeratorLogin(req.body?.login);
    if(user.id===channel)return send(res,400,{error:"CANNOT_GRANT_SELF"});
    const found=await moderatedChannels(user.id,[channel]);
    if(!found.has(channel))return send(res,403,{error:"NOT_CHANNEL_MODERATOR"});
    const {data:current,error:lookupError}=await db.from("streamers").select("access_status").eq("twitch_user_id",channel).maybeSingle();
    if(lookupError)throw new Error("DATABASE_ERROR");
    if(current?.access_status!=="approved")return send(res,403,{error:"MODERATOR_ACCESS_DENIED"});
    const {data,error}=await db.from("collection_moderators").upsert({
      channel_id:channel,moderator_id:user.id,twitch_login:user.login,display_name:user.display_name
    },{onConflict:"channel_id,moderator_id"}).select("moderator_id,twitch_login,display_name,granted_at").single();
    if(error)throw new Error("DATABASE_ERROR");
    return send(res,200,{moderator:data});
  }catch(e){
    if(["INVALID_TWITCH_LOGIN","TWITCH_USER_NOT_FOUND"].includes(e.message))return send(res,400,{error:e.message});
    return reportAccessError(res,e);
  }
};
