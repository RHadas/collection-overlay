const { completionStatus, normalizePersonalRating, normalizePersonalComment } = require("./personal-review");
const { normalizeCoverUrl } = require("./security");
function safeCover(value) {
  try { return normalizeCoverUrl(value); } catch (_) { return null; }
}
function stripLegacyStatus(value) {
  // Seeded legacy entries sometimes stored a planning status in the release metadata.
  // Keep the factual platform/year portions without displaying obsolete states.
  return String(value || "").split(/\s*[·|]\s*/).filter(part=>!/(?:ожида(?:ется|ние)|в\s+планах|планируется|запланировано|не\s+(?:пройдено|просмотрено)|в\s+процессе)/i.test(part)).join(" · ");
}
function toOverlayItem(row) {
  const meta = row.metadata && typeof row.metadata === "object" ? row.metadata : {};
  const legacy = meta.legacy && typeof meta.legacy === "object" ? meta.legacy : {};
  const movie = row.item_type === "movie";
  let personalRating=null,personalComment=null;
  try { personalRating=normalizePersonalRating(row.personal_rating); } catch (_) {}
  try { personalComment=normalizePersonalComment(row.personal_comment); } catch (_) {}
  const status=completionStatus(row.item_type);
  return {
    id: row.id,
    title: row.title,
    cover: safeCover(row.cover_url || legacy.cover),
    appid: /^\d+$/.test(String(legacy.appid || meta.appid || "")) ? Number(legacy.appid || meta.appid) : null,
    sub: legacy.sub || (Array.isArray(meta.genres) ? meta.genres.join(" / ") : "") || meta.genre || (movie ? "Фильм" : "Игра"),
    tags: Array.isArray(legacy.tags) ? legacy.tags : (Array.isArray(meta.tags) ? meta.tags : []),
    status,
    score: personalRating !== null ? String(personalRating) : "—",
    meta: stripLegacyStatus(legacy.meta) || meta.release_date || meta.released || "",
    // The existing Twitch client renders desc/rating; only an explicit personal
    // comment/score can populate them. Raw provider and demo data stay in storage.
    desc: personalComment || "",
    rating: status + (personalRating !== null ? " · Оценка: " + personalRating + " / 10" : "")
  };
}
module.exports = { toOverlayItem };
