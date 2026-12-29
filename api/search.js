const {catalogQuery}=require("../search-core");
const { rankSuggestions } = require("../lib/catalog-suggestions");
const { requireCollectionScope } = require("../lib/collection-scope");
const { getSupabase, send, getSession, checkRateLimit, method } = require("../lib/server");
module.exports = async function handler(req, res) {
  if (!method(req, res, ["GET"])) return;
  const supabase = getSupabase();
  const session = getSession(req);
  if (!(await checkRateLimit(req, res, supabase, "search", 60, 60, session && session.sub))) return;
  const auth = await requireCollectionScope(req, res, supabase); if (!auth) return;
  const type = req.query.type === "movie" ? "movie" : "game";
  const q = String(req.query.q || "").trim();
  if (q.length < 2) return send(res, 400, { error: "QUERY_TOO_SHORT" });
  if (q.length > 120) return send(res, 400, { error: "QUERY_TOO_LONG" });
  try {
    if (type === "game") {
      if (!process.env.RAWG_API_KEY) return send(res, 503, { error: "RAWG_NOT_CONFIGURED" });
      const url = new URL("https://api.rawg.io/api/games");
      url.searchParams.set("key", process.env.RAWG_API_KEY); url.searchParams.set("search", catalogQuery(q,type)); url.searchParams.set("page_size", "20");
      const r = await fetch(url, { signal: AbortSignal.timeout(8000) }); if (!r.ok) return send(res, 502, { error: "RAWG_UPSTREAM_ERROR" });
      const data = await r.json();
      return send(res, 200, { results: rankSuggestions(q,(data.results || []).map(x => ({
        title: x.name, external_source: "rawg", external_id: String(x.id), item_type: "game",
        cover_url: x.background_image || null, metadata: { released: x.released, rating: x.rating, genres: (x.genres || []).map(g => g.name) }
      }))) });
    }
    if (!process.env.TMDB_API_KEY) return send(res, 503, { error: "TMDB_NOT_CONFIGURED" });
    const url = new URL("https://api.themoviedb.org/3/search/movie");
    url.searchParams.set("api_key", process.env.TMDB_API_KEY); url.searchParams.set("query", catalogQuery(q,type)); url.searchParams.set("include_adult", "false");
    const r = await fetch(url, { signal: AbortSignal.timeout(8000) }); if (!r.ok) return send(res, 502, { error: "TMDB_UPSTREAM_ERROR" });
    const data = await r.json();
    return send(res, 200, { results: rankSuggestions(q,(data.results || []).map(x => ({
      title: x.title, external_source: "tmdb", external_id: String(x.id), item_type: "movie",
      cover_url: x.poster_path ? "https://image.tmdb.org/t/p/w500" + x.poster_path : null,
      metadata: { release_date: x.release_date, overview: x.overview, original_title: x.original_title }
    }))) });
  } catch (e) { console.error("Search API:", e.message); return send(res, 502, { error: "SEARCH_FAILED" }); }
};