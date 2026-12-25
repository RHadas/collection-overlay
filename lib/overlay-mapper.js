const { normalizeCoverUrl } = require("./security");
function safeCover(value) {
  try { return normalizeCoverUrl(value); } catch (_) { return null; }
}
function toOverlayItem(row) {
  const meta = row.metadata && typeof row.metadata === "object" ? row.metadata : {};
  const legacy = meta.legacy && typeof meta.legacy === "object" ? meta.legacy : {};
  const movie = row.item_type === "movie";
  return {
    ...legacy,
    id: row.id,
    title: row.title,
    ...(movie ? { cover: safeCover(row.cover_url || legacy.cover) } : {}),
    ...(!movie && safeCover(row.cover_url || legacy.cover) ? { cover: safeCover(row.cover_url || legacy.cover) } : {}),
    appid: legacy.appid || meta.appid || null,
    sub: legacy.sub || (Array.isArray(meta.genres) ? meta.genres.join(" / ") : "") || meta.genre || (movie ? "Фильм" : "Игра"),
    tags: Array.isArray(legacy.tags) ? legacy.tags : (Array.isArray(meta.tags) ? meta.tags : []),
    score: legacy.score || (meta.rating != null ? String(meta.rating) : "—"),
    meta: legacy.meta || meta.release_date || meta.released || "",
    desc: legacy.desc || meta.overview || meta.description || "",
    rating: legacy.rating || (meta.rating != null ? "Оценка: " + meta.rating : "")
  };
}
module.exports = { toOverlayItem };
