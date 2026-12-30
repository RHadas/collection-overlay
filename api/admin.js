const {inspectControls,setControl}=require("../lib/feature-controls");
const { getSupabase, send, getSession, requireOwner, requireSameOrigin, checkRateLimit, method } = require("../lib/server");
module.exports = async function handler(req, res) {
  if (!method(req, res, ["GET", "POST"])) return;
  if (req.method === "POST" && !requireSameOrigin(req, res)) return;
  const supabase = getSupabase();
  const session = getSession(req);
  if (!(await checkRateLimit(req, res, supabase, "platform_admin", req.method === "GET" ? 60 : 20, 60, session && session.sub))) return;
  const auth = await requireOwner(req, res, supabase); if (!auth) return;
  if (req.method === "GET") {
    if(req.query?.feature_controls==="1"){
      const state=await inspectControls(supabase);
      if(req.query.catalog_health==="1")state.health=await require("../lib/catalog-health").readHealth(supabase,state);
      return send(res,200,state);
    }
    if(req.query?.moderators_for!==undefined){
      const id=req.query.moderators_for;
      if(typeof id!=="string"||!/^\d{1,32}$/.test(id))return send(res,400,{error:"INVALID_STREAMER_ID"});
      const [grants,activity]=await Promise.all([
        supabase.from("collection_moderators").select("moderator_id,twitch_login,display_name,granted_at").eq("channel_id",id).order("granted_at"),
        supabase.from("moderator_activity").select("moderator_id,item_id,action,created_at").eq("channel_id",id).order("created_at",{ascending:false}).limit(30)
      ]);
      if(grants.error||activity.error)return send(res,500,{error:"DATABASE_ERROR"});
      return send(res,200,{moderators:grants.data||[],activity:activity.data||[]});
    }
    if (req.query?.collection_for !== undefined) {
      return require("./collection")({ ...req, headers:req.headers, socket:req.socket, method:"GET", query:{collection_for:req.query.collection_for} },res);
    }

    const [apps, streamers] = await Promise.all([
      supabase.from("connection_applications").select("*").order("submitted_at", { ascending: false }),
      supabase.from("streamers").select("twitch_user_id,twitch_login,display_name,access_status,account_role,created_at").order("created_at", { ascending: false })
    ]);
    if (apps.error || streamers.error) return send(res, 500, { error: "DATABASE_ERROR" });
    return send(res, 200, { applications: apps.data || [], streamers: streamers.data || [] });
  }
  const b = req.body || {};
  if(b.action==="set_feature_control"){const result=await setControl(supabase,b,auth.session.sub);return send(res,result.status,result.state||{error:result.error});}
  if (b.action === "provision_twitch_reviewers") {
    // Owner-authenticated, same-origin POST; fixed official account list only.
    try {
      const reviewers = await require("../lib/twitch-reviewers").provisionReviewers(supabase, auth.session.sub);
      return send(res, 200, { reviewers });
    } catch (e) {
      const error = ["TWITCH_USER_NOT_FOUND","TWITCH_VERIFICATION_UNAVAILABLE","TWITCH_REVIEW_IDENTITY_MISMATCH"].includes(e.message) ? e.message : "DATABASE_ERROR";
      return send(res, error === "DATABASE_ERROR" ? 500 : 503, { error });
    }
  }
  if(b.action==="revoke_moderator"){
    if(typeof b.twitch_user_id!=="string"||!/^\d{1,32}$/.test(b.twitch_user_id)||typeof b.moderator_id!=="string"||!/^\d{1,32}$/.test(b.moderator_id))return send(res,400,{error:"INVALID_TWITCH_USER"});
    const {error}=await supabase.from("collection_moderators").delete().eq("channel_id",b.twitch_user_id).eq("moderator_id",b.moderator_id);
    if(error)return send(res,500,{error:"DATABASE_ERROR"});
    return send(res,200,{ok:true});
  }
  // Compatibility with already-open admin pages; use the same validated CRUD handler.
  if (b.action === "update_collection_item") {
    if (typeof b.twitch_user_id !== "string" || !/^\d{1,32}$/.test(b.twitch_user_id)) return send(res,400,{error:"INVALID_STREAMER_ID"});
    return require("./collection")({ ...req, headers:req.headers, socket:req.socket, method:"PUT", query:{id:b.item_id,collection_for:b.twitch_user_id}, body:b },res);
  }
  if (!b.twitch_user_id || !["approve","reject","suspend","revoke"].includes(b.action)) return send(res, 400, { error: "INVALID_ACTION" });
  if (String(b.twitch_user_id) === auth.session.sub) return send(res, 400, { error: "CANNOT_CHANGE_OWNER" });
  const status = b.action === "approve" ? "approved" : b.action === "reject" ? "rejected" : b.action === "revoke" ? "revoked" : "suspended";
  const { error: streamError } = await supabase.from("streamers").update({ access_status: status, updated_at: new Date().toISOString() })
    .eq("twitch_user_id", String(b.twitch_user_id));
  if (streamError) return send(res, 500, { error: "DATABASE_ERROR" });
  const { error: appError } = await supabase.from("connection_applications").update({
    status, reviewed_at: new Date().toISOString(), reviewed_by_twitch_id: auth.session.sub,
    review_note: b.note || null
  }).eq("twitch_user_id", String(b.twitch_user_id)).eq("status", "pending");
  if (appError) return send(res, 500, { error: "DATABASE_ERROR" });
  return send(res, 200, { ok: true, status });
};
