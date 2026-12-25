const { getSupabase, send, requireUser, requireSameOrigin, method } = require("../lib/server");
module.exports = async function handler(req, res) {
  if (!method(req, res, ["GET", "POST", "PUT", "DELETE"])) return;
  if (req.method !== "GET" && !requireSameOrigin(req, res)) return;
  const supabase = getSupabase();
  const auth = await requireUser(req, res, supabase); if (!auth) return;
  const owner = auth.session.sub;
  if (req.method === "GET") {
    const { data, error } = await supabase.from("collection_items").select("*")
      .eq("twitch_user_id", owner).order("item_type").order("title");
    if (error) return send(res, 500, { error: "DATABASE_ERROR" });
    return send(res, 200, { items: data || [] });
  }
  if (req.method === "POST") {
    const b = req.body || {};
    if (!["game", "movie"].includes(b.item_type) || !String(b.title || "").trim()) return send(res, 400, { error: "INVALID_ITEM" });
    const row = {
      twitch_user_id: owner, item_type: b.item_type, title: String(b.title).trim(),
      external_source: ["rawg","tmdb","manual"].includes(b.external_source) ? b.external_source : "manual",
      external_id: b.external_id ? String(b.external_id) : null,
      cover_url: b.cover_url || null, metadata: b.metadata && typeof b.metadata === "object" ? b.metadata : {}
    };
    const { data, error } = await supabase.from("collection_items").insert(row).select("*").single();
    if (error) return send(res, error.code === "23505" ? 409 : 500, { error: error.code === "23505" ? "DUPLICATE" : "DATABASE_ERROR" });
    return send(res, 201, { item: data });
  }
  const id = req.query.id || (req.body && req.body.id);
  if (!id) return send(res, 400, { error: "ITEM_ID_REQUIRED" });
  if (req.method === "DELETE") {
    const { error } = await supabase.from("collection_items").delete().eq("id", id).eq("twitch_user_id", owner);
    if (error) return send(res, 500, { error: "DATABASE_ERROR" });
    return send(res, 200, { ok: true });
  }
  const b = req.body || {}, patch = {};
  ["title","cover_url","metadata"].forEach(k => { if (b[k] !== undefined) patch[k] = b[k]; });
  if (b.item_type && ["game","movie"].includes(b.item_type)) patch.item_type = b.item_type;
  patch.updated_at = new Date().toISOString();
  const { data, error } = await supabase.from("collection_items").update(patch).eq("id", id)
    .eq("twitch_user_id", owner).select("*").maybeSingle();
  if (error) return send(res, 500, { error: "DATABASE_ERROR" });
  if (!data) return send(res, 404, { error: "NOT_FOUND" });
  return send(res, 200, { item: data });
};