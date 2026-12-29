const { requireModeratorScope } = require("./moderator-access");
const { requireUser, requireOwner, send } = require("./server");

// collection_for remains master-owner only. moderator_for requires a live
// Twitch role check plus an explicit grant from the channel owner.
async function requireCollectionScope(req, res, db) {
  const target = req.query?.collection_for;
  const moderator = req.query?.moderator_for;
  if (moderator !== undefined) {
    if (target !== undefined) { send(res,400,{error:"AMBIGUOUS_COLLECTION_SCOPE"});return null; }
    return requireModeratorScope(req,res,db,moderator);
  }
  if (target === undefined) {
    const auth = await requireUser(req, res, db);
    return auth ? { ...auth, collectionId: auth.session.sub, delegated: false } : null;
  }
  const auth = await requireOwner(req, res, db);
  if (!auth) return null;
  if (typeof target !== "string" || !/^\d{1,32}$/.test(target)) {
    send(res, 400, { error: "INVALID_STREAMER_ID" });
    return null;
  }
  const { data, error } = await db.from("streamers").select("twitch_user_id").eq("twitch_user_id", target).maybeSingle();
  if (error || !data) {
    send(res, error ? 500 : 404, { error: error ? "DATABASE_ERROR" : "STREAMER_NOT_FOUND" });
    return null;
  }
  return { ...auth, collectionId: target, delegated: true };
}
module.exports = { requireCollectionScope };
