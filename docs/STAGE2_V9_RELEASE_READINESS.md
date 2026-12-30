# Stage II / V9 — Release Readiness (30 December 2026)

**Draft only.** PR #31 (Catalog V2) and PR #32 (Media Center) continue from
V8. Do not merge, change production, apply SQL to working data, publish a Twitch
version, call the real Telegram bot, or purchase services during this cycle.

## Provider rights and release decisions

The information below is from the providers' own published pages reviewed for
V9. It is not a license grant, eligibility determination or confirmation of a
specific account's plan. Paid access is a separate owner decision.

| Source | Official sources | V9 decision |
| --- | --- | --- |
| RAWG | <https://rawg.io/apidocs>, <https://rawg.io/tos_api>, <https://api.rawg.io/docs/>| Pricing limits Free to non-commercial, 20,000/month and required backlinks. Older terms describe limited commercial use. Resolve discrepancy in writing with api@rawg.io before commercial activation. Non-commercial test only if entitled. |
| IGDB | <https://api-docs.igdb.com/#account-creation>, <https://api-docs.igdb.com/#partnership>, <https://api-docs.igdb.com/#faq> | API documentation states both noncommercial and commercial access are free, but commercial use requires the official partnership process and user-facing attribution. Contact partner@igdb.com; no promise of automatic approval. 4 requests/s and 8 open requests upstream. |
| Steam | <https://partner.steamgames.com/doc/webapi/IStoreService>, <https://steamcommunity.com/dev/apiterms>, <https://partner.steamgames.com/doc/webapi_overview/auth> | Official GetAppList accepts a web API key, cursor and game filter. Key tied to app, confidential; use terms include end-user personal use, disclaimers, no unsolicited marketing and daily call cap. Verify key eligibility and catalog storage/artwork use, no purchase or key rotation. Do not use deprecated or undocumented endpoints as fallback. |
| TMDB | <https://developer.themoviedb.org/docs/faq> | Free developer access for non-commercial use with attribution; separate commercial licensing. Confirm images/credits and actual key type. |
| OMDb | <https://www.omdbapi.com/apikey.aspx>, <https://www.omdbapi.com/> | Free 1,000/day; CC BY-NC 4.0, proper attribution, no commercial use absent license. No patron poster API. |
| IMDb | <https://help.imdb.com/article/imdb/general-information/can-i-use-imdb-data-in-my-software/G5JTRESSHJBBHTGX> | No scraping or database republishing using free personal data. Cross-ID only via entitled providers; separate official commercial agreement before any direct use. |
| Wikidata | <https://www.wikidata.org/wiki/Wikidata:Licensing>, <https://www.wikidata.org/wiki/Wikidata:Data_access> | CC0 structured data; do not conclude that linked artwork or external catalog data is CC0. Public probes only, low volume and identifying user agent. |
| Kinopoisk | No general-purpose authorized public data API/license confirmed. | Identifier mapping via Wikidata only. No site scrape, unofficial API or paid offering assumed. |

Existing source rights are not validated merely because an API key works.
Use only entitled data, retain provenance, review license/credits placement
against <https://dev.twitch.tv/docs/extensions/review/guidelines-and-policies/>.
No monetization until applicable written terms and attribution are settled.
Internal daily limits are not contractual quotas; include other traffic sharing
a key, and do not increase limits automatically. No release of unapproved
sources.

## Test-only key acquisition — owner action

Use the provider's registration UI. Do not accept a paid plan, rotate/revoke
an existing working key, change the existing Twitch application, or paste
credentials in a chat, PR, source file or screenshot. If any provider disallows
a separate test key for this project or requires payment, stop and mark blocked.
Keys alone do not authorize deployment or monetization.

| Key name (temporary test credential) | Where to obtain it |
| --- | --- |
| `SC_TEST_IGDB_CLIENT_ID` and `SC_TEST_IGDB_CLIENT_SECRET` | <https://dev.twitch.tv/console/apps>: Register a **new** application, e.g. Streamer Collection Catalog Test, distinct from extension/working OAuth app. IGDB docs say localhost redirect is unused and Client Type Confidential is required; create New Secret for the new app only. |
| `SC_TEST_STEAM_WEB_API_KEY` | <https://steamcommunity.com/dev/apikey>: use entitled user Web API key for the specific app; ensure that chosen private test runner complies with key confidentiality terms. Do not change an existing working key or buy anything. |
| `SC_TEST_RAWG_API_KEY` | <https://rawg.io/apidocs>: Get API Key for entitled noncommercial tests; separate from Production. |
| `SC_TEST_TMDB_API_KEY` | <https://www.themoviedb.org/settings/api>: developer API key (v3, not the read access bearer token); new separately authorized test credential only. |
| `SC_TEST_OMDB_API_KEY` | <https://www.omdbapi.com/apikey.aspx>: FREE key, verify email, noncommercial tests only. |

Use an owner-controlled isolated runner. If owner agrees that private GitHub
Actions is suitable for the providers' key confidentiality conditions, create
only these temporary test secrets at
<https://github.com/RHadas/collection-overlay/settings/secrets/actions>.
Repository secrets may be referenced by other authorized repository workflows:
do not store real production keys, keep repository access restricted, review
the exact test commit and workflow before granting any secret, remove temporary
secrets after testing, revoke only temporary keys if appropriate. No need for
GitHub Pro, new paid environments or Vercel environment changes. If this
storage is not acceptable, use the same test script in a private local runner
with ephemeral process environment instead (never save keys in shell history).

Workflow `.github/workflows/stage2-live-catalog.yml` runs only on a fresh
`sc-stage2-live-probe` label event on same-repository draft PR #31 and its
specific branch, checking out that exact head SHA. No automatic live keyed
calls on pushes/PR synchronization. After keys are in place, the owner explicitly
authorizes adding that label. Run a direct identity and a normal title probe per provider; at most 4 requests per
provider (20 maximum for all five), no external data logs, no credentials in
output, no deployment. Missing credential => blocked, not pass. Any blocked or
failed provider makes the optional keyed contract job non-green. Remove label
and secrets after the run. No retry loop. A configured key's presence does not
prove provider availability. If Actions refuses to run this new branch-only
workflow, do not edit main; use a private local runner with identical script.
Never use a production API key to satisfy this gate.

## Technical verification and artifacts

- First-page exact-count pagination detects a PostgREST cap smaller than the
  requested page size; use actual returned offsets; count once, not every page.
  A short page cannot silently truncate an existing collection. Bounded fallback
  for absent count and fail-closed on inconsistent count/oversized collection.
  No claim of a transactional snapshot across multiple HTTP requests.
- Verify direct OMDb title lookup returns the same IMDb ID; refuse empty IGDB
  access tokens before starting a catalog request.
- CI fixture uses PostgreSQL 17, actual PostgREST with 250-row cap, actual
  pinned Supabase JS and actual HTTP application handlers. Signed session
  creation/revocation, API owner/streamer access, cross-collection refusal,
  CSRF/CORS, count/paging, mock provider -> cache -> add -> duplicate -> master
  disabled -> read/edit, account quota even after IP change. External provider
  and Twitch auth remain mocked in this fixture; public Wikidata probes are
  separately real. No network use beyond loopback for the full-route fixture.
- SQL backup/restore compares all synthetic rows across collections, roles,
  settings and telemetry; Media compares all synthetic posts/settings/limits,
  including uncertain status and schedule. No live backup/export.
- Build ZIP twice and compare exact bytes/hash, client-only allowlist; validate
  Vercel public directory allowlist, no server-secret configuration marker.
  These are review-only artifacts, not the submitted Twitch R9 build or
  permission to upload. No package is sent to Twitch.
- Actual hosted database topology: two existing active projects (Postgres 17).
  Supabase's free plan grants two active projects:
  <https://supabase.com/docs/guides/platform/billing-faq>. Do not pause either
  project or create a third paid project. CI disposable Postgres + PostgREST
  and browser stand are useful but not a full hosted Supabase/Auth/Vault/pg_net,
  real OAuth or Twitch deployment. An isolated real test bot remains a gate.
- No changes to the existing Media Center UI, current webhook, release drafts,
  schedule, bot's role, API key or service settings.

## Decision matrix: no go until required gate verified

| Gate | Owner decision/action |
| --- | --- |
| Initial Twitch review | Observe decision in console; if approved release the reviewed build only with explicit owner confirmation; if rejected use the actual feedback. |
| Provider permissions & account eligibility | Confirm license/credits and test-only keys. Missing/unapproved optional source stays disabled; legacy source rights must also be resolved before commercial use. |
| Real live probes | Run explicitly; verify source/title/IDs and response behavior; no paid or production key. Real Steam index is not checked merely by probing one page. Require reviewed manifest and allowable packaging/refresh before activating Steam. |
| Representative environment | Approve a truly isolated hosted target or local Supabase test, no replacement of working projects; assess exact hosted grants, OAuth and real bot in isolation. |
| Backup & migration | Separate approval of verified actual target, encrypted backup, restore rehearsal, existing data collision check and reviewed tracked migration. No blind live apply. |
| Protected preview | One justified non-production preview after prior checks and permission. Verify Twitch host placement/auth and independent owner/streamer/viewer/mobile behavior. |
| Actual release | Separate permission for merge, schema changes, deployment and gradual source enablement; new Twitch version may require review. |
| Rollback | Turn off affected feature first, preserve schema/IDs/reviews, use known-good artifact and verified backup plan. SQL down guard refuses V2 identity loss. No auto-replay of uncertain Telegram delivery. |

After first approved release, stabilize with a small initial cohort, then
release the ready update. Do not add Stage III or new functionality before
the validated release. A green fixture CI is not a green release decision.
