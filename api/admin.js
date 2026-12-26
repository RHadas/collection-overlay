const { getSupabase, send, getSession, requireOwner, requireSameOrigin, checkRateLimit, method } = require("../lib/server");
module.exports = async function handler(req, res) {
  if (!method(req, res, ["GET", "POST"])) return;
  if (req.method === "POST" && !requireSameOrigin(req, res)) return;
  const supabase = getSupabase();
  const session = getSession(req);
  if (!(await checkRateLimit(req, res, supabase, "platform_admin", req.method === "GET" ? 60 : 20, 60, session && session.sub))) return;
  const auth = await requireOwner(req, res, supabase); if (!auth) return;
  if (req.method === "GET") {
    const [apps, streamers] = await Promise.all([
      supabase.from("connection_applications").select("*").order("submitted_at", { ascending: false }),
      supabase.from("streamers").select("twitch_user_id,twitch_login,display_name,access_status,account_role,created_at").order("created_at", { ascending: false })
    ]);
    if (apps.error || streamers.error) return send(res, 500, { error: "DATABASE_ERROR" });
    if (req.query && req.query.collection_for) {
      const streamerId = String(req.query.collection_for);
      if (!/^\\d{1,32}$/.test(streamerId)) return send(res, 400, { error: "INVALID_STREAMER_ID" });
      const { data, error } = await supabase.from("collection_items").select("*")
        .eq("twitch_user_id", streamerId).order("item_type").order("title").limit(500);
      if (error) return send(res, 500, { error: "DATABASE_ERROR" });
      return send(res, 200, { items: data || [] });
    }
    return send(res, 200, { applications: apps.data || [], streamers: streamers.data || [] });
  }
  const b = req.body || {};
  if (b.action === "update_collection_item") {
    if (!b.twitch_user_id || !/^\\d{1,32}$/.test(String(b.twitch_user_id)) || !b.item_id) return send(res, 400, { error: "INVALID_COLLECTION_ITEM" });
    const { normalizeCoverUrl, normalizeTitle, normalizeMetadata } = require("../lib/security");
    const patch = {};
    try {
      if (b.title !== undefined) patch.title = normalizeTitle(b.title);
      if (b.cover_url !== undefined) patch.cover_url = normalizeCoverUrl(b.cover_url);
      if (b.metadata !== undefined) patch.metadata = normalizeMetadata(b.metadata);
    } catch (error) { return send(res, 400, { error: error.message }); }
    if (b.item_type !== undefined) {
      if (!["game", "movie"].includes(b.item_type)) return send(res, 400, { error: "INVALID_ITEM_TYPE" });
      patch.item_type = b.item_type;
    }
    if (b.external_source !== undefined) {
      if (!["rawg", "tmdb", "manual"].includes(b.external_source)) return send(res, 400, { error: "INVALID_EXTERNAL_SOURCE" });
      patch.external_source = b.external_source;
    }
    if (b.external_id !== undefined) {
      if (b.external_id !== null && (typeof b.external_id !== "string" || b.external_id.length > 128)) return send(res, 400, { error: "INVALID_EXTERNAL_ID" });
      patch.external_id = b.external_id || null;
    }
    if (!Object.keys(patch).length) return send(res, 400, { error: "EMPTY_UPDATE" });
    patch.updated_at = new Date().toISOString();
    const { data, error } = await supabase.from("collection_items").update(patch)
      .eq("id", b.item_id).eq("twitch_user_id", String(b.twitch_user_id)).select("*").maybeSingle();
    if (error) return send(res, 500, { error: "DATABASE_ERROR" });
    if (!data) return send(res, 404, { error: "COLLECTION_ITEM_NOT_FOUND" });
    return send(res, 200, { item: data });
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