const { completionStatus, normalizePersonalRating, normalizePersonalComment } = require("./personal-review");
const { normalizeCoverUrl } = require("./security");
function safeCover(value) {
  try { return normalizeCoverUrl(value); } catch (_) { return null; }
}
function text(value, max=200) { return typeof value === "string" ? value.slice(0,max) : ""; }
function tags(value) { return Array.isArray(value) ? value.filter(x=>typeof x==="string").slice(0,40).map(x=>x.slice(0,80)) : []; }
function stripLegacyStatus(value) {
  // Seeded legacy entries sometimes stored a planning status in the release metadata.
  // Keep the factual platform/year portions without displaying obsolete states.
  return text(value,300).split(/\s*[·|]\s*/).filter(part=>!/(?:ожида(?:ется|ние)|в\s+планах|планируется|запланировано|не\s+(?:пройдено|просмотрено)|в\s+процессе)/i.test(part)).join(" · ");
}
function toOverlayItem(row) {
  const meta = row.metadata && typeof row.metadata === "object" ? row.metadata : {};
  const legacy = meta.legacy && typeof meta.legacy === "object" ? meta.legacy : {};
  const movie = row.item_type === "movie";
  let personalRating=null,personalComment=null;
  try { personalRating=normalizePersonalRating(row.personal_rating); } catch (_) {}
  try { personalComment=normalizePersonalComment(row.personal_comment); } catch (_) {}
  const status=completionStatus(row.item_type);
  const author = personalComment && /^[a-z0-9_]{1,25}$/i.test(row.personal_comment_author || "") ? row.personal_comment_author : null;
  const candidate = legacy.appid ?? meta.appid;
  const appIdText = typeof candidate === "number" || typeof candidate === "string" ? String(candidate) : "";
  const steamId = /^\d{1,10}$/.test(appIdText) ? appIdText : null;
  return {
    id: row.id,
    title: row.title,
    ...(text(meta.original_title)?{original_title:text(meta.original_title)}:{}),
    ...(tags(meta.alternative_titles).length?{alternative_titles:tags(meta.alternative_titles).slice(0,20)}:{}),
    cover: safeCover(row.cover_url || legacy.cover) || (steamId && !movie ? `https://cdn.cloudflare.steamstatic.com/steam/apps/${steamId}/header.jpg` : null),
    // Older hosted clients turn appid into a store link; suppress it without deleting stored IDs.
    appid: null,
    sub: text(legacy.sub) || text(tags(meta.genres).join(" / ")) || text(meta.genre) || (movie ? "Фильм" : "Игра"),
    tags: tags(Array.isArray(legacy.tags) ? legacy.tags : meta.tags),
    status,
    score: personalRating !== null ? String(personalRating) : "—",
    meta: stripLegacyStatus(legacy.meta) || text(meta.release_date,100) || text(meta.released,100),
    // The existing Twitch client renders desc/rating; only an explicit personal
    // comment/score can populate them. Raw provider and demo data stay in storage.
    desc: personalComment ? (author ? "@" + author + ": " + personalComment : personalComment) : "",
    comment_author: author,
    rating: status + (personalRating !== null ? " · Оценка: " + personalRating + " / 10" : "")
  };
}
module.exports = { toOverlayItem };

