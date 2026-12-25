const { getSupabase, send, method } = require("../lib/server");

const GITHUB_PAGES_ORIGIN = "https://rhadas.github.io";
function setCors(req, res) {
  const origin = String(req.headers.origin || "");
  const isPreview = /^https:\/\/collection-overlay(?:-[a-z0-9-]+)?-mrnovgorodov-2382\.vercel\.app$/i.test(origin);
  if (origin === GITHUB_PAGES_ORIGIN || isPreview) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
}

function toOverlayItem(row) {
  const meta = row.metadata && typeof row.metadata === "object" ? row.metadata : {};
  const legacy = meta.legacy && typeof meta.legacy === "object" ? meta.legacy : {};
  const movie = row.item_type === "movie";
  return {
    ...legacy,
    id: row.id,
    title: row.title,
    ...(movie ? { cover: row.cover_url || legacy.cover || null } : {}),
    ...(row.cover_url && !movie ? { cover: row.cover_url } : {}),
    appid: legacy.appid || meta.appid || null,
    sub: legacy.sub || (Array.isArray(meta.genres) ? meta.genres.join(" / ") : "") || meta.genre || (movie ? "Фильм" : "Игра"),
    tags: Array.isArray(legacy.tags) ? legacy.tags : (Array.isArray(meta.tags) ? meta.tags : []),
    score: legacy.score || (meta.rating != null ? String(meta.rating) : "—"),
    meta: legacy.meta || meta.release_date || meta.released || "",
    desc: legacy.desc || meta.overview || meta.description || "",
    rating: legacy.rating || (meta.rating != null ? "Оценка: " + meta.rating : "")
  };
}

module.exports = async function handler(req, res) {
  setCors(req, res);
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type");
    res.setHeader("Access-Control-Max-Age", "600");
    res.statusCode = 204;
    return res.end();
  }
  if (!method(req, res, ["GET"])) return;
  const channelId = String(req.query.channel_id || "").trim();
  if (!/^\d{1,30}$/.test(channelId)) return send(res, 400, { error: "INVALID_CHANNEL_ID" });

  try {
    const supabase = getSupabase();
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

    res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=30");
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
