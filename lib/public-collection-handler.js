function createExtensionCollectionHandler(deps) {
  const { getSupabase, send, method, toOverlayItem, setCors, checkRateLimit } = deps;
  return async function handler(req, res) {
    setCors(req, res);
    if (req.method === "OPTIONS") {
      res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
      res.setHeader("Access-Control-Allow-Headers", "Content-Type");
      res.setHeader("Access-Control-Max-Age", "600");
      res.statusCode = 204;
      return res.end();
    }
    if (!method(req, res, ["GET"])) return;
    try {
      const supabase = getSupabase();
      if (checkRateLimit && !(await checkRateLimit(req, res, supabase, "public_extension", 120, 60))) return;
      const channelId = String((req.query && req.query.channel_id) || "").trim();
      if (!/^\d{1,30}$/.test(channelId)) return send(res, 400, { error: "INVALID_CHANNEL_ID" });
      const { data: streamer, error: streamerError } = await supabase.from("streamers")
        .select("twitch_user_id,access_status")
        .eq("twitch_user_id", channelId)
        .maybeSingle();
      if (streamerError) return send(res, 500, { error: "DATABASE_ERROR" });
      if (!streamer || streamer.access_status !== "approved") {
        return send(res, 403, { error: "CHANNEL_NOT_APPROVED" });
      }

      const { data, error } = await supabase.from("collection_items").select("*")
        .eq("twitch_user_id", channelId).order("item_type").order("title");
      if (error) return send(res, 500, { error: "DATABASE_ERROR" });

      return send(res, 200, {
        channel_id: channelId,
        games: (data || []).filter(x => x.item_type === "game").map(toOverlayItem),
        movies: (data || []).filter(x => x.item_type === "movie").map(toOverlayItem)
      });
    } catch (error) {
      console.error("Extension collection API:", error.message);
      return send(res, 500, { error: "SERVER_CONFIG_ERROR" });
    }
  };
}
module.exports = { createExtensionCollectionHandler };
