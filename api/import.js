const { supabase, send, requireUser, method } = require("../lib/server");
async function resolveLine(line, type) {
  if (type === "game") {
    if (!process.env.RAWG_API_KEY) return { title: line, item_type: "game", external_source: "manual" };
    const u = new URL("https://api.rawg.io/api/games"); u.searchParams.set("key", process.env.RAWG_API_KEY); u.searchParams.set("search", line); u.searchParams.set("page_size", "1");
    const r = await fetch(u); const j = await r.json(); const x = j.results && j.results[0];
    return x ? { title: x.name, item_type: "game", external_source: "rawg", external_id: String(x.id), cover_url: x.background_image || null, metadata: { released: x.released, rating: x.rating, genres: (x.genres || []).map(g => g.name) } } : { title: line, item_type: "game", external_source: "manual" };
  }
  if (!process.env.TMDB_API_KEY) return { title: line, item_type: "movie", external_source: "manual" };
  const u = new URL("https://api.themoviedb.org/3/search/movie"); u.searchParams.set("api_key", process.env.TMDB_API_KEY); u.searchParams.set("query", line);
  const r = await fetch(u); const j = await r.json(); const x = j.results && j.results[0];
  return x ? { title: x.title, item_type: "movie", external_source: "tmdb", external_id: String(x.id), cover_url: x.poster_path ? "https://image.tmdb.org/t/p/w500" + x.poster_path : null, metadata: { release_date: x.release_date, overview: x.overview } } : { title: line, item_type: "movie", external_source: "manual" };
}
module.exports = async function handler(req, res) {
  if (!method(req, res, ["POST"])) return;
  const auth = await requireUser(req, res); if (!auth) return;
  const text = String((req.body || {}).text || "");
  const mode = (req.body || {}).duplicate_mode === "update" ? "update" : "skip";
  if (!text.trim() || text.length > 200000) return send(res, 400, { error: "TEXT_REQUIRED_OR_TOO_LARGE" });
  const lines = text.split(/\r?\n/).map(x => x.trim()).filter(x => x && !x.startsWith("//"));
  let section = "game", added = 0, updated = 0, skipped = 0, failed = 0;
  const results = [];
  for (const raw of lines) {
    if (/^#\s*(movies|films)/i.test(raw)) { section = "movie"; continue; }
    if (/^#\s*games/i.test(raw)) { section = "game"; continue; }
    let type = section, name = raw;
    const prefix = raw.match(/^(game|games|movie|film|films)\s*:\s*(.+)$/i);
    if (prefix) { type = /movie|film/i.test(prefix[1]) ? "movie" : "game"; name = prefix[2].trim(); }
    const csv = raw.match(/^(game|movie|film)\s*,\s*(.+)$/i);
    if (csv) { type = /movie|film/i.test(csv[1]) ? "movie" : "game"; name = csv[2].trim(); }
    if (!name) continue;
    try {
      const item = await resolveLine(name, type);
      const { data: existing, error: lookupError } = await supabase.from("collection_items").select("id")
        .eq("twitch_user_id", auth.session.sub).eq("item_type", item.item_type).ilike("title", item.title).maybeSingle();
      if (lookupError) throw lookupError;
      if (existing && mode === "skip") { skipped++; results.push({ title: item.title, status: "SKIPPED" }); continue; }
      if (existing) {
        const { error } = await supabase.from("collection_items").update({ ...item, updated_at: new Date().toISOString() })
          .eq("id", existing.id).eq("twitch_user_id", auth.session.sub);
        if (error) throw error; updated++; results.push({ title: item.title, status: "UPDATED" });
      } else {
        const { error } = await supabase.from("collection_items").insert({ ...item, twitch_user_id: auth.session.sub });
        if (error) throw error; added++; results.push({ title: item.title, status: "ADDED" });
      }
    } catch (e) { failed++; results.push({ title: name, status: "FAILED", reason: e.code || "IMPORT_ERROR" }); }
  }
  return send(res, 200, { added, updated, skipped, failed, results });
};