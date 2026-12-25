const { getSupabase, send, getSession, requireUser, requireSameOrigin, checkRateLimit, method } = require("../lib/server");
const { normalizeCoverUrl, normalizeTitle, normalizeMetadata } = require("../lib/security");

async function resolveLine(line, type) {
  if (type === "game") {
    if (!process.env.RAWG_API_KEY) return { title: line, item_type: "game", external_source: "manual" };
    const u = new URL("https://api.rawg.io/api/games"); u.searchParams.set("key", process.env.RAWG_API_KEY); u.searchParams.set("search", line); u.searchParams.set("page_size", "1");
    const r = await fetch(u, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error("RAWG_HTTP_" + r.status);
    const j = await r.json(); const x = j.results && j.results[0];
    return x ? { title: x.name, item_type: "game", external_source: "rawg", external_id: String(x.id), cover_url: x.background_image || null, metadata: { released: x.released, rating: x.rating, genres: (x.genres || []).map(g => g.name) } } : { title: line, item_type: "game", external_source: "manual" };
  }
  if (!process.env.TMDB_API_KEY) return { title: line, item_type: "movie", external_source: "manual" };
  const u = new URL("https://api.themoviedb.org/3/search/movie"); u.searchParams.set("api_key", process.env.TMDB_API_KEY); u.searchParams.set("query", line);
  const r = await fetch(u, { signal: AbortSignal.timeout(8000) }); if (!r.ok) throw new Error("TMDB_HTTP_" + r.status);
  const j = await r.json(); const x = j.results && j.results[0];
  return x ? { title: x.title, item_type: "movie", external_source: "tmdb", external_id: String(x.id), cover_url: x.poster_path ? "https://image.tmdb.org/t/p/w500" + x.poster_path : null, metadata: { release_date: x.release_date, overview: x.overview } } : { title: line, item_type: "movie", external_source: "manual" };
}

async function findExistingItem(supabase, ownerId, item) {
  const base = () => supabase.from("collection_items").select("id")
    .eq("twitch_user_id", ownerId).eq("item_type", item.item_type);

  if (item.external_id != null) {
    const byIdentity = await base().eq("external_source", item.external_source)
      .eq("external_id", item.external_id).maybeSingle();
    if (byIdentity.error || byIdentity.data) return byIdentity;
  }

  // The current database also enforces one normalized title per streamer/type.
  // Escape LIKE metacharacters so titles containing '%' or '_' are literal.
  const literalTitle = item.title.replace(/[\\%_]/g, "\\function findExistingItem(supabase, ownerId, item) {
  let query = supabase.from("collection_items").select("id")
    .eq("twitch_user_id", ownerId).eq("item_type", item.item_type);
  if (item.external_id != null) {
    query = query.eq("external_source", item.external_source).eq("external_id", item.external_id);
  } else {
    // Escape LIKE metacharacters so titles containing '%' or '_' are literal.
    const literalTitle = item.title.replace(/[\\%_]/g, "\\$&");
    query = query.ilike("title", literalTitle);
  }
  return query.maybeSingle();
}");
  return base().ilike("title", literalTitle).maybeSingle();
}

async function updateExistingItem(supabase, ownerId, id, item) {
  const { error } = await supabase.from("collection_items")
    .update({ ...item, updated_at: new Date().toISOString() })
    .eq("id", id).eq("twitch_user_id", ownerId);
  if (error) throw error;
}

module.exports = async function handler(req, res) {
  if (!method(req, res, ["POST"])) return;
  if (req.method === "POST" && !requireSameOrigin(req, res)) return;
  const supabase = getSupabase();
  const session = getSession(req);
  if (!(await checkRateLimit(req, res, supabase, "collection_import", 3, 60, session && session.sub))) return;
  const auth = await requireUser(req, res, supabase); if (!auth) return;
  const text = String((req.body || {}).text || "");
  const mode = (req.body || {}).duplicate_mode === "update" ? "update" : "skip";
  if (!text.trim() || text.length > 200000) return send(res, 400, { error: "TEXT_REQUIRED_OR_TOO_LARGE" });
  const lines = text.split(/\r?\n/).map(x => x.trim()).filter(x => x && !x.startsWith("//"));
  if (lines.length > 40) return send(res, 413, { error: "TOO_MANY_LINES", max_lines: 40 });
  let section = "game";
  const jobs = [];
  for (const raw of lines) {
    if (/^#\s*(movies|films)/i.test(raw)) { section = "movie"; continue; }
    if (/^#\s*games/i.test(raw)) { section = "game"; continue; }
    let type = section, name = raw;
    const prefix = raw.match(/^(game|games|movie|film|films)\s*:\s*(.+)$/i);
    if (prefix) { type = /movie|film/i.test(prefix[1]) ? "movie" : "game"; name = prefix[2].trim(); }
    const csv = raw.match(/^(game|movie|film)\s*,\s*(.+)$/i);
    if (csv) { type = /movie|film/i.test(csv[1]) ? "movie" : "game"; name = csv[2].trim(); }
    if (name) jobs.push({ name, type });
  }
  if (jobs.length > 40) return send(res, 413, { error: "TOO_MANY_ITEMS", max_items: 40 });
  let added = 0, updated = 0, skipped = 0, failed = 0, cursor = 0;
  const results = new Array(jobs.length);

  async function worker() {
    while (true) {
      const index = cursor++;
      if (index >= jobs.length) return;
      const job = jobs[index];
      try {
        const item = await resolveLine(job.name, job.type);
        item.title = normalizeTitle(item.title || job.name);
        item.cover_url = normalizeCoverUrl(item.cover_url);
        item.metadata = normalizeMetadata(item.metadata);
        if (item.external_id != null) item.external_id = String(item.external_id).slice(0, 128);

        const { data: existing, error: lookupError } = await findExistingItem(supabase, auth.session.sub, item);
        if (lookupError) throw lookupError;
        if (existing && mode === "skip") {
          skipped++; results[index] = { title: item.title, status: "SKIPPED" }; continue;
        }
        if (existing) {
          await updateExistingItem(supabase, auth.session.sub, existing.id, item);
          updated++; results[index] = { title: item.title, status: "UPDATED" }; continue;
        }

        const { error: insertError } = await supabase.from("collection_items")
          .insert({ ...item, twitch_user_id: auth.session.sub });
        if (!insertError) {
          added++; results[index] = { title: item.title, status: "ADDED" }; continue;
        }

        // A concurrent import may have inserted the same catalog identity after
        // the lookup. The database unique index is authoritative; re-read and
        // apply the requested duplicate mode instead of reporting a false failure.
        if (insertError.code === "23505") {
          const { data: raced, error: raceLookupError } = await findExistingItem(supabase, auth.session.sub, item);
          if (raceLookupError) throw raceLookupError;
          if (raced && mode === "skip") {
            skipped++; results[index] = { title: item.title, status: "SKIPPED" }; continue;
          }
          if (raced && mode === "update") {
            await updateExistingItem(supabase, auth.session.sub, raced.id, item);
            updated++; results[index] = { title: item.title, status: "UPDATED" }; continue;
          }
        }
        throw insertError;
      } catch (e) {
        failed++;
        results[index] = { title: job.name, status: "FAILED", reason: e.code || e.message || "IMPORT_ERROR" };
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(5, jobs.length) }, worker));
  return send(res, 200, { added, updated, skipped, failed, results });
};
