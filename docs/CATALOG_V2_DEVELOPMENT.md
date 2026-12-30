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

## Stage II checkpoint (2026-12-29)
- Owner-only runtime controls via existing /api/admin GET feature_controls=1 and same-origin POST set_feature_control. Requires a separate reviewed SQL draft (catalog-v2-controls-draft.sql) and CATALOG_RUNTIME_CONTROLS=true. CATALOG_V2_ENABLED and individual configured/authorized provider switches are hard limits; runtime cannot bypass them. Master kill switch disables new sources without erasing individual preferences. Missing table / malformed response / unavailable DB fails closed to baseline sources. Existing linked records remain editable. Revision comparison prevents stale writes. No secret values leave the server.
- Stable ordered pagination reads beyond the default 1000 rows for public/private collections and imports. Hard bound 10,000 rows, fail rather than silently truncate. Offset pagination is not a transactional snapshot; concurrent writes can shift pages. Before high-volume release consider keyset pagination/revision snapshot and real database load tests. Controls table creation, linked-ID uniqueness and all migrations remain unapplied.
- IMDb identifiers can be pasted as bare tt IDs or full IMDb links. Steam full URL or steam:AppID uses index/verified IGDB links, never fetches user-supplied URLs. Wikidata P2603 can retain an unambiguous Kinopoisk film ID, P345 an unambiguous IMDb ID; no direct Kinopoisk API, scraping, rating or poster collection. Property documentation: https://www.wikidata.org/wiki/Property:P2603 . Third-party APIs are not proof of permission to commercialize Kinopoisk data. Evaluate written terms/rights and restrictions before any activation.
- Optional upstream response timeout now aborts fetches; cache identity incorporates hashed provider credentials and fixture identity. OMDb "too many results" is an explicit provider failure, not a no-match. Import recognizes direct catalog IDs, rejects a conflicting requested type and does not create an uncertain manual URL record. Personal data and user-generated comments are never sent to catalog providers.
- RU/EN language switch and preference separated by viewer/config/creator/admin scope. Explicit choice > saved choice > Twitch query locale > browser, unsupported locale defaults to EN. Static labels and trusted UI constants translated, never user titles/comments. Core coverage is implemented; residual technical messages and completeness of both languages require browser review, including layout on Twitch mobile. Media Center is in a separate draft branch, locale not shared, no translation of post content or Telegram messages.
- Test fixture load: 2,000 records × 40 queries per run: baseline R9 median 5,954 ms vs pre-final V2 1,958 ms (~3x; same ranked results); scripts/benchmark-stage2.cjs exercises 10,000 records, 100,000 Steam index entries, 100 simultaneous identical provider requests (one fixture upstream call), 21 bounded pages. Measurements local only; not production throughput or network latency. Per-query bounded memoization added for repeated fuzzy comparisons.
- Security review: owner auth requires active revocable session and owner role; same-origin check on mutations; server validates provider IDs, URL scheme/host, image allowlist, type, rate limits and max input; runtime controls fail closed with optimistic locking; SQL draft enables RLS and explicitly grants service role only. Existing moderation-specific permissions, CORS, session revocation and no-store behavior retained. Existing linked-ID conflicts are never silently merged, and manual records of different known years remain separate. Still outstanding: isolated PostgreSQL execution of both SQL drafts, adversarial concurrent write verification, execution/concurrency verification of the new transactional unlinked cross-source dedupe draft, real provider license/key verification, actual browser/Twitch E2E and real p95. No claims of complete security or production readiness.
- Deployment block intact for internal-release-audit-*; do not merge until owner separately approves after Twitch review. Main and Media Center production branches unchanged.

- A separate advisory-lock trigger draft (catalog-v2-dedupe-race-draft.sql) addresses the unlinked same-title/date race with exact matching and conflicting-ID veto, while skipping unrelated review edits. It is not executed and must be validated on isolated PostgreSQL at READ COMMITTED, including moderator RPC, concurrent writes/deadlocks, rollback and query cost. Do not apply without approval.
- Creator and Master collection lists now render at most 50 records at a time; smart search still covers the entire authorized collection, counts reflect full matches, page index clamps after deletions and resets on filters/type/channel changes. Page navigation reuses the last filtered result while confirmed mutations replace the source array. UI smoke testing remains required.

## Stage II — 2026-12-30 isolated verification checkpoint
- Exact routes for Steam/IGDB/RAWG/TMDB/IMDb/Wikidata IDs and supported game/movie URLs. User input is parsed, never used as an upstream URL; slug/ID response identity is checked before accepting returned records. New catalog sources remain disabled by default. RAWG/TMDB direct links only use their existing configured keys. For IGDB, validated Steam UID plus exact Steam URL are required, not either field alone.
- Provider hardening: 2 MiB bound before JSON decoding, bounded result counts, no upstream URL/credential logging, conservative IGDB process-local 4 requests/sec and 8 in-flight max (not a distributed rate limit). Cache includes original Wikidata text when aliases map to common expanded queries; token state is isolated per transport and credential identity. Provider failures remain explicit; import rejects partial results. A real network and credentials test is still required.
- Identity matching is now deliberately stricter than fuzzy UI search. NFC, case and whitespace normalization preserve non-Latin titles; no merge solely from fuzzy text. An explicit differing release year or conflicting provider ID vetoes enrichment, even for an alias/primary match. Cross-source aliases cannot collapse two different provider records sharing an integer ID. SQL trial uses the same conservative title strategy and rejects unverified isolation levels during identity changes. Test the actual PostgreSQL collations/Unicode behavior before rollout; no database changes have been applied.
- `scripts/test-stage2-db.sh` and `tests/sql/` initialize a disposable CI service database named `sc_catalog_fixture` from a **synthetic** baseline plus the tracked moderator/review/session migrations, then apply the three SQL drafts, check service-only grants, control rows, review preservation, scope/revocation, concurrent inserts, 1,000-row reads and trigger rollback. No database URL, production secrets or actual records are read. Only an explicit GitHub Actions service container ID is accepted. A conditional PR-only workflow job is prepared; local executor lacks PostgreSQL/Docker. Check that the isolated job actually completes; do not infer database success from the normal unit-test CI alone. Supabase CLI is unavailable, so no migration has been generated or applied.
- Portable offline stand: `python3 scripts/isolated-demo/build.py --out /tmp/sc-demo/index.html` builds four actual branch UIs with an inline synthetic backend. Pass `--media /path/to/PR32/media-service` to include Media Center. `node scripts/isolated-demo/test.cjs /tmp/sc-demo/index.html` verifies simulated routes, duplicate handling, flags, queue, reset, and embedded scripts. No network, credential prompts, production calls, or bot sends; only fixture data. UI is a mock-backed test, not live integration or a verified Twitch browser run. Do not publish the fixture as a product demo without labelling it. The standalone generated file is not tracked; builder and fixture tests are tracked.
- Local measurement (2026-12-30, synthetic): 10,000 rows, 1,143 ms cold, 272.8 ms p50 / 463.2 ms p95 over eight warm queries; 100,000 Steam fixture entries, 14 ms search; 100 simultaneous identical provider queries, one mock upstream call (47 ms in total); 21 mock pages, 10,000 rows. Not a real service throughput/latency result. 162 unit tests plus syntax and fixture tests passed before save. Browser binaries, real Postgres and Supabase CLI unavailable locally. Browser/Twitch E2E, actual provider keys/data rights, distributed quotas, migration preflight and rollback on isolated representative schema remain release gates.
- Licensing check: IGDB official docs explicitly describe a free commercial partnership with visible attribution; contact partner@igdb.com before commercial activation. Steam GetAppList documentation allows web API keys and documents input_json; check Steam terms and asset rights before creating the actual index. TMDB developer API is non-commercial with attribution; commercial licensing is separate. IMDb non-commercial datasets cannot be republished as a database; use only the TMDB-mediated title ID for now. Wikidata structured facts/IDs are CC0; do not assume any images or other site content are CC0. No direct official commercial KinoPoisk API was established from the reviewed public official materials; retain unambiguous linked P2603 IDs only. OMDb and all external media rights remain license-gated. No external keys purchased/requested or enabled; paid decisions require owner approval.
- References reviewed: https://api-docs.igdb.com/ (authentication, rate limits, partnership FAQ); https://partner.steamgames.com/doc/webapi/IStoreService ; https://developer.themoviedb.org/docs/faq ; https://help.imdb.com/article/imdb/general-information/can-i-use-imdb-data-in-my-software/G5JTRESSHJBBHTGX ; https://www.wikidata.org/wiki/Wikidata:Licensing ; https://www.omdbapi.com/legal.htm ; https://supabase.com/docs/guides/database/postgres/row-level-security .

### Verified CI evidence, 2026-12-30
- Commit `479205ce1783a217a1b2a450098c7a00742a6692`: GitHub run `52720929281`, jobs `validate` and `stage2-isolated-postgres` succeeded. The SQL log explicitly reports success for RLS, flags, linked/unlinked identity, review edits, RPC scope/revocation, and blocking the second concurrent insert. 1,000-row fixture insert and 500-row scoped read completed; PostgreSQL reported 0.497 ms execution time for that fixture query (not production latency). The service container was removed by the runner. Media PR #32 commit `7c9f0dd217163aef26f612e90e0193472c357d45`, run `52720937779`, passed npm audit, syntax, unit tests and static build.
- Added draft-only Chromium workflow using pinned Playwright, a pinned PR #32 checkout and a local-only generated stand. It checks all five surfaces with mock data and rejects external HTTP requests; no live auth or deploy. Confirm the specific browser job and logs independently. Updated fixture PUT route to accept body IDs and preserve collection ownership, plus direct-ID fixtures.
- Chromium run `52721698240` (Ubuntu 24.04) passed the actual fixture UIs for Creator (add/duplicate/edit/locale), Master (scope/provider settings), Viewer (tab/search) and Config (mock Twitch/counts). The Media panel timed out at its mock login because native form submission is blocked by the iframe sandbox; the isolated builder now dispatches a synthetic submit event while leaving form-action none and sandbox restrictions intact. Re-run before claiming Media/browser success.

### Owner fixture feedback — localization follow-up
- Owner reported partial Russian translations in Creator Console and Master Admin, a full-width locale switch in Master Admin, and successful mock Media Center draft submission.
- Added explicit translations in both directions for navigation headings, role/connection statuses, source state, viewer/config labels, counters with Russian pluralization, and compact switch in the admin header. UI-only translation; user content is not changed. Technical provider names and error codes can remain as-is.
- Added a unit regression and desktop/mobile browser smoke assertions, including both locales across all five fixture screens. No production deployment or database calls.
- Browser regression found the viewer switch had been mounted in the hidden Twitch-mode header. Moved it to the persistent tab row, outside the tab container that is re-rendered. Localized record save/update/delete messages as well.

### Owner fixture feedback — compact provider list and instant locale switching
- Feature-control rows now use a bounded 520 px grid, small fixed native checkbox, provider name and state badge. No unrelated form input styles determine checkbox size.
- Locales switch within the current document; no confirm dialog or navigation. Static labels are captured before loading records; each interface updates dynamic UI from existing data without fetching or writing. Selected collection, filters, open editor and typed data remain in memory. Technical error codes and provider names can remain unchanged.
- The autonomous stand uses 440 px maximum viewer iframe width by default (an approximate component preview, not a claim about Twitch embed dimensions), with an optional wide display.
- Browser regression assertions cover both languages, no dialog/navigation or mock API call during locale changes, preserved unsaved editor values, mobile/desktop provider geometry and viewer sizing. Genuine destructive actions and publication confirmation still retain their original safeguards.

## Stage II — source observability and live contract rehearsal (draft)

- Section 05: the Catalog V2 master switch pauses optional sources without changing
  their individual settings; RAWG and TMDB remain independent. Health cards show
  configured/effective status and the presence (not correctness/freshness) of the Steam
  index. An absent index is not ready. Demo numbers are explicitly fictional.
- Optional server-only `CATALOG_HEALTH_PERSIST=true` requires the reviewed
  `docs/catalog-v2-health-draft.sql` migration. **Do not turn this on or apply the SQL
  to a working database now.** Six cumulative rows, service role only; one bounded
  RPC per authorized lookup/import, no raw queries, credentials, IDs, response bodies
  or active polling. Provider operations and coalesced cache hits are separate;
  latency measures provider operations, not individual HTTP requests or end-to-end
  latency. Cache-only batches preserve the last real outcome. Lost telemetry is
  tolerated (750 ms deadline); counters are best effort, not billing metrics, global
  rate enforcement or guaranteed usage totals. Multi-instance load and hot-row
  contention still require rehearsal before enabling the write path. No quotas
  are inferred. Owner-only GET is non-cacheable; absence of the migration degrades
  to disabled/unavailable, not a catalog outage.
- Low-volume LIVE contract check, deliberately not automatic in CI:
  `SC_TEST_LIVE_CATALOG=yes node scripts/live-catalog-smoke.cjs wikidata` (public
  metadata), or the same command with exactly one of rawg/igdb/steam/tmdb/omdb.
  Only isolated `SC_TEST_RAWG_API_KEY`, `SC_TEST_IGDB_CLIENT_ID`,
  `SC_TEST_IGDB_CLIENT_SECRET`, `SC_TEST_STEAM_WEB_API_KEY`,
  `SC_TEST_TMDB_API_KEY`, `SC_TEST_OMDB_API_KEY` are read; no production
  credential fallback. Set credentials in a private environment, never in chat,
  committed files or CLI arguments. Fixed known examples, at most four HTTP
  requests per check, no real database access. A successful check establishes
  only the specific response contract, not licensing or capacity.
- Steam uses documented IStoreService GetAppList with a bounded page/cursor.
  Full server-private index sync requires both `SC_ALLOW_STEAM_INDEX_SYNC=yes`
  and `SC_STEAM_STORAGE_PERMISSION=confirmed` after reviewed permission;
  never trigger it automatically during build or search. Source and artwork
  permission remain release gates. IMDb exact identifiers via TMDB/OMDb; no
  direct IMDb or Kinopoisk scraping. Wikidata CC0 metadata is distinct from artwork.
- Synthetic load: 10,000 collection rows, 100,000 Steam fixture entries, 1,000
  equal concurrent lookups coalesced to one fixture call, 1,000 distinct requests
  in waves of 50, bounded cache eviction, pagination, aggregate SQL permission and
  rollback tests. No external provider traffic. Media companion commit tests 100
  overlapping preview dispatches and 1,000 duplicate approvals; one send each.
- New health table and RPC are additive, disabled by default; prior feature-control
  JSON unchanged unless the optional health query parameter is passed. Before a
  rollout, confirm test-only credentials/licensing, run smoke checks, rehearse the
  migration against representative isolated schema (with rollback), distributed
  request quotas, Twitch E2E and real-device checks. No main, Production, working
  database, Twitch review package or Vercel deployment requested.

## Stage II V6: global admission, rollback and source rights
See `STAGE2_RELEASE_GATE.md` for current source rights research, live smoke
credentials, staged release and guarded rollback. The optional draft
`catalog-v2-limits-draft.sql` plus server wrapper implements rolling admission
windows, internal UTC daily budgets, bounded expiring concurrency leases and
shared 429 cooldown. Default disabled; when enabled, unavailable admission RPC
fails closed for new upstream work. Individual successful local-cache hits or
Steam-index queries still work. Pending cache entries are never evicted to
create duplicate in-flight work; new distinct misses at capacity fail safely.
