# Streamer Collection — stage II V6 release gates (review only, 2026-12-30)

No action in this document authorizes main, Production, working Supabase
projects, the submitted Twitch asset version, or the real Telegram bot.
All SQL remains in docs, not auto-run migrations. No new paid service.

## Source permissions (research, not a license grant)

| Source | Official reference | Decision before activation |
| --- | --- | --- |
| RAWG | <https://rawg.io/apidocs>, <https://rawg.io/tos_api> | Pricing describes the free plan as non-commercial; an older API TOS mentions limited commercial use. Get written clarification, confirm attribution/backlink and quotas; do not assume permission. |
| Steam | <https://steamcommunity.com/dev/apiterms>, <https://partner.steamgames.com/doc/webapi/IStoreService> | Confirm key eligibility and permission for catalog refresh, third-party game artwork and storage. Explicit one-page or index sync only. |
| IGDB | <https://api-docs.igdb.com/> | Non-commercial terms; contact official partnership channel about intended monetization. Published limit 4/s and 8 open; draft uses stricter 3 admissions/s and 8 leases. |
| TMDB | <https://developer.themoviedb.org/docs/faq> | Non-commercial API with attribution; separate commercial licensing. Use approved logo and required attribution in an eligible credits surface. |
| OMDb | <https://www.omdbapi.com/apikey.aspx> | CC BY-NC 4.0, free key daily cap 1,000. Do not monetize its data absent separate permission; no poster retrieval. |
| IMDb | <https://help.imdb.com/article/imdb/general-information/can-i-use-imdb-data-in-my-software/G5JTRESSHJBBHTGX>, <https://data.imdb.com/documentation/api-documentation/> | No site scraping or direct dataset ingest; public identifiers only through separately authorized provider data; paid official API requires explicit approval. |
| Wikidata | <https://www.wikidata.org/wiki/Wikidata:Data_access>, <https://www.wikidata.org/wiki/Wikidata:Licensing> | Structured data CC0; linked images/artwork separate; conservative identifying user-agent, bounded requests. |
| Kinopoisk | No official general-purpose licensed API verified. | Keep identifier mapping only from Wikidata; unofficial API does not establish authorization, no direct scrape or paid subscription. |

For every provider confirm the intended product use, re-use/storage, displayed
artwork, required attribution and actual key plan. Check Twitch
[content policy](https://dev.twitch.tv/docs/extensions/review/guidelines-and-policies/)
and [off-site linking](https://dev.twitch.tv/docs/extensions/review/submission-best-practices)
before adding provider credits/links to a viewer surface. Do not add a Telegram
advertisement/QR to the viewer extension. A neutral project news/support link on the
standalone creator portal may be reviewed separately; do not alter submission.

## Isolated live acceptance (one source at a time)
- Never copy real credentials, production URLs, data or sessions. Set test-only
  environment variables locally in private test runner, not PR comments.
- `SC_TEST_LIVE_CATALOG=yes node scripts/live-catalog-smoke.cjs wikidata` needs no
  key; a scheduled/pull-request probe is not a load test; failure is reported.
- If missing credentials, the smoke intentionally does not send anything:
  `SC_TEST_RAWG_API_KEY`, `SC_TEST_TMDB_API_KEY`, `SC_TEST_OMDB_API_KEY`,
  `SC_TEST_STEAM_WEB_API_KEY`, `SC_TEST_IGDB_CLIENT_ID`,
  `SC_TEST_IGDB_CLIENT_SECRET`. Select one source argument at a time.
- Do not use paid keys/plans without approval. Live smoke demonstrates a single
  response shape, not licensing, SLA or load. Record provider status without
  key, URL parameters, user search query or external response contents. Wikidata mismatch diagnostics contain only fixed boolean shape checks. Include default multilingual labels (mul) documented at <https://www.wikidata.org/wiki/Help:Default_values_for_labels_and_aliases>; do not invent missing titles.

## Isolated DB and health
- CI starts PostgreSQL 17 (matching the major version of both existing Supabase projects) in a disposable container named sc_catalog_fixture;
  the script rejects other DB names and does not read DATABASE_URL. Both existing hosted projects remain untouched; no third hosted project is created within the two-project free allocation. Its schema is
  synthetic and derived from tracked migrations, not a verified production dump.
- Apply the V2 schema/controls/dedupe/health/limits drafts in order after the old
  migrations. Confirm existing constraints and grants on a separately approved
  representative isolated Supabase project before any rollout.
- `CATALOG_V2_ENABLED`, optional providers and runtime toggles stay off until
  license/keys/index/attribution are ready. `CATALOG_HEALTH_PERSIST=true` and
  `CATALOG_DISTRIBUTED_LIMITS=true` remain off by default and are independently
  tested. Never set on the production project in this cycle.
- Limit acquisition is per actual HTTP JSON operation (including IGDB OAuth),
  rolling window of admissions, UTC internal daily budgets, max concurrent
  leases, 15s expiry and bounded cooldown after HTTP 429. Use DB clock and
  service-only access, fixed six rows, no user IDs or provider keys/URLs.
- If limit RPC times out/missing: deny new network calls, cached or local Steam
  results may still be returned. A lost release expires; a lost cooldown update
  is not proof of provider backoff. Admission timing is not precise HTTP wire
  timing, daily UTC budgets are conservative internal caps not remaining vendor
  quotas. Check actual provider contract and shared-key traffic before setting
  final values. No shared cross-tenant request history. Cache per instance only.
- Monitoring reads sanitized internal counters, distinguish fixture and active
  status. Measurements from pg SQL sessions are not Vercel/Supabase WAN latency.
  Validate p95 end-to-end / hot-row contention in representative isolated setup.

## Rollback and activation checklist
1. Keep moderation version and production unchanged until Twitch decision.
2. Approve representative isolated target, test-only credentials/licensing;
   validate migration and SQL backup/restore on it, all role/RLS and API contracts.
3. Rehearse feature-off behavior, legacy data integrity and no duplicate posts.
   Test public/owner/moderator/streamer access, OAuth and sessions, CSRF, XSS,
   rate limits, secret isolation, error sanitization and all five UI surfaces.
4. After moderation and explicit user approval, one necessary protected Preview
   and Twitch hosted end-to-end checks; do not merge in advance.
5. Separate approvals for schema migration, merge, actual Production deploy
   and enabling providers one at a time. Use verified backups and rollback
   artifact. Keep default legacy sources and UI compatibility in test.
6. If a provider fails: disable that provider (or master gate), disable telemetry
   if needed, retain schema and data. A code rollback must have been rehearsed
   with V2 records; do not narrow the schema blindly. The guarded
   `catalog-v2-rollback-draft.sql` refuses narrowing if V2 primary or linked
   catalog IDs exist. Counters/control tables are preserved. No collection
   records, reviews, IDs, posts or settings may be silently deleted.
7. For Media Center, verify private owner-only approval and one-way claim on
   disposable DB; production Vault/pg_net, bot and scheduled queue are untouched.
   Unknown Telegram send outcome must remain blocked, never automatic retry.

## V7 owner feedback: relevance and component preview
- The previous fixture accepted the article "The" as a sufficient partial match
  and supplied unrelated titles. The real search API and fixture now share one
  title/alternate-title scoring gate, suppress short substring and unrelated
  hits, and retain distinct sequel identities. Viewer/Creator/Master lists
  use the same search core. Genre/tag matching is available in saved collections,
  not catalog suggestions; comments are not search evidence. Explicit IDs and
  import confidence/identity decisions are unchanged.
- The fixture catalog includes four distinct Matrix films; only the original
  is initially saved. The viewer can search only saved records. Provider
  responses may differ, and real keyed upstream availability remains unverified.
- The stand simulates a host-controlled SC button on the right, with a single
  compact 440px maximum component opening on the left. No wide mode. Real Twitch
  Video Component placement and size remain controlled by Twitch and the
  configured component, not JavaScript in the iframe. The production component
  still fills its given iframe, with slightly improved compact type and no
  redundant media-category subtitle. See
  <https://dev.twitch.tv/docs/extensions/designing/component-guidelines/>.
- No change to Twitch moderation, hosted services or permanent data.
