const {readPages}=require("./read-pages");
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
      const channelId = req.query?.channel_id;
      if (typeof channelId!=="string" || !/^\d{1,30}$/.test(channelId)) return send(res, 400, { error: "INVALID_CHANNEL_ID" });
      const supabase = getSupabase();
      if (checkRateLimit && !(await checkRateLimit(req, res, supabase, "public_extension", 120, 60))) return;
      const { data: streamer, error: streamerError } = await supabase.from("streamers")
        .select("twitch_user_id,access_status")
        .eq("twitch_user_id", channelId)
        .maybeSingle();
      if (streamerError) return send(res, 500, { error: "DATABASE_ERROR" });
      if (!streamer || streamer.access_status !== "approved") {
        return send(res, 403, { error: "CHANNEL_NOT_APPROVED" });
      }

      if(req.query.summary==="1"){
        const counts=await Promise.all(["game","movie"].map(type=>supabase.from("collection_items").select("id",{count:"exact",head:true}).eq("twitch_user_id",channelId).eq("item_type",type)));
        if(counts.some(x=>x.error||!Number.isSafeInteger(x.count)))return send(res,500,{error:"DATABASE_ERROR"});
        return send(res,200,{channel_id:channelId,counts:{games:counts[0].count,movies:counts[1].count}});
      }
      const { data, error } = await readPages(options=>supabase.from("collection_items").select("id,item_type,title,cover_url,metadata,personal_rating,personal_comment,personal_comment_author",options)
        .eq("twitch_user_id", channelId).order("item_type").order("title").order("id"));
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

