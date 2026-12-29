const { requireUser, requireOwner, send } = require("./server");

// A target supplied by the caller is an owner-only operation, even if it is
// the caller's own ID. Ordinary Creator requests always use the signed session.
async function requireCollectionScope(req, res, db) {
  const target = req.query?.collection_for;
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
