# Catalog V2 — isolated development
Base: Twitch moderation R9, main 0df41cbafacba6f2f702d008729f5af6c436ac1d.
Do not deploy, change production schema, overwrite the uploaded Twitch ZIP, or enable new sources while this release is in review.

## Catalog architecture
- RAWG and TMDB remain primary and work without new keys. For Cyrillic TMDB requests use ru-RU (existing title hints still supported). Direct IMDb title links use official TMDB Find, not scraping.
- IGDB: App Access Token using **separate** Twitch application credentials, server-only; optional names, genre, platforms, first release date, summary, official cover CDN, Steam ID only when external UID and Steam URL agree. Direct Steam link resolves via IGDB external games.
- Steam: independent search against an offline **name/AppID** index from documented IStoreService GetAppList; not an undocumented store search endpoint. Steam metadata in phase one is name, AppID, and header reference, enriched via IGDB/RAWG when linked. Full Steam reviews/descriptions/platform details are future work requiring verified API and data rights. Index builder is manual (not run or deployed); include private index in a later isolated build after licensing and verify Vercel file tracing; design incremental refresh before scale.
- Films: optional Wikidata structured metadata (CC0), title search then film-type verification, English/Russian labels, exact release date where available, IMDb IDs. No Wikimedia images added without separate asset license checks. Not a complete substitute for TMDB and classifications must be tested for mature content and wrong types.
- OMDb: optional licensed-only adapter for movie search and exact IMDb ID. Do not enable with default CC BY-NC data in a commercial service. Separate review of data/images required. OMDb posters not loaded. IMDb direct commercial service is a candidate for later if licensed; no scraping and no non-commercial IMDb dataset copied.
- Search sources in parallel; bounded responses and 2-minute, max 160-entry process-local cache of provider data; merge verified IDs or exact cross-provider title + full release date if no ID conflict. A bridge can merge independent groups only if identities do not conflict. Ambiguous results remain separate for user selection. Import fails closed on partial source outage rather than arbitrarily classify.
- On catalog V2 writes, validate source/type/IDs and compare existing records; SQL review draft adds unique linked-ID indices for concurrent writes. Keep personal ratings/comments and primary identities. Race by unlinked title/full date still needs transactional canonical-identity strategy before scale; different editions must not be collapsed blindly.

## Data licensing and docs
- IGDB: https://api-docs.igdb.com/ (commercial partnership contact partner@igdb.com, verify attribution and data rights before paid/public activation).
- Steam: https://partner.steamgames.com/doc/webapi/IStoreService ; https://steamcommunity.com/dev/apiterms (also verify cover asset usage).
- TMDB: https://developer.themoviedb.org/reference/find-by-id ; verify commercial terms separately.
- Wikidata: https://www.wikidata.org/wiki/Wikidata:Licensing ; https://www.wikidata.org/wiki/Wikidata:Data_access .
- OMDb: https://www.omdbapi.com/apikey.aspx (CC BY-NC 4.0); https://www.omdbapi.com/legal.htm . Do not enable until permission/appropriate license and Twitch content screening.
- IMDb: https://help.imdb.com/article/imdb/general-information/can-i-use-imdb-data-in-my-software/G5JTRESSHJBBHTGX ; https://data.imdb.com/documentation/api-documentation/ .

## Activation sequence AFTER Twitch review
1. Keep this branch deploy-disabled. Obtain rights and credentials; use a truly isolated database/API preview. No secrets in source, no shared production collection keys.
2. Current production constraint allows only rawg/tmdb/manual (read-only metadata check). The SQL under docs/catalog-v2-schema-draft.sql is **not** a migration; first generate a proper CLI migration, run duplicate preflight and test on isolated Postgres; check RLS, unique constraints, moderator RPC and rollback before any release approval.
3. Configure server-only `CATALOG_V2_ENABLED=true` only after migration in test; then selectively set `IGDB_ENABLED=true`, `IGDB_CLIENT_ID`, `IGDB_CLIENT_SECRET`; `STEAM_CATALOG_ENABLED=true` only after private index build with `STEAM_WEB_API_KEY`; `WIKIDATA_ENABLED=true`; `OMDB_ENABLED=true` + `OMDB_API_KEY` only if rights secured.
4. Integration tests with real credentials in isolated test: Routine Steam/IGDB/RAWG, remakes/editions, Russian film aliases, IMDb URL, posters, rates and API outage. Inspect source attribution and Twitch allowed image hosts; no store link in Twitch viewer.
5. Run test, syntax, browser smoke; one deliberate Preview only if needed. No production merge or deployment without owner approval. Do not update original Twitch version; submit reviewed next version when appropriate.

## Performance
- Creator and master: cache immutable per-record search entries and precompute searchable tokens; query transliteration/numbers reused across records. Coalesce local render with animation frame; offscreen cards use browser content-visibility; catalog debounce 350 ms. Creator loads collection and team in parallel.
- Viewer: cached filter results by active tab and query; index refreshed only on dataset changes; coalesced input renders; lazy/async covers; existing pagination retained. No cross-channel viewer cache or auth cache.
- Config: ask public API for count-only response; separate exact game/movie counts after approval check, fallback to previous full response on older backend. Public collection selects only needed fields, still no-store and auth/access/rate checks.
- Server: warm Supabase client singleton keyed by config (never cache authorization or sessions). Bulk import reads each item type once per request and refreshes on uniqueness race; writes remain scoped and moderator transaction checks intact.
- Follow-up: measure real p50/p95 in isolated Preview (network and cold starts), paginate private lists and database query results over 1000 items, add bounded cache across warm instances if licensing/quotas permit, review separate Media Center performance independently. Do not claim real production speed from mocked benchmarks.
