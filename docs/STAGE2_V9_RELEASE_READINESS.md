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

## 30 December 2026 — verified live-probe closeout

All six provider adapters have returned their expected direct-identity and
title example in bounded real requests; no single all-provider live run was
green, and no vendor SLA or public/commercial license is inferred.

| Source | Observed results and evidence |
| --- | --- |
| IGDB | Direct identity + ROUTINE title, each with a fresh test OAuth token; 2/2. [Run 52825887718](https://github.com/RHadas/collection-overlay/actions/runs/52825887718). |
| OMDb | The Matrix by IMDb ID + title; 2/2 in the same run. |
| TMDB | IMDb ID + Russian title, 2/2 in private run 52832961156 (private repository). |
| RAWG | Direct URL succeeded in 52832961156; the first title adapter timed out. Independent one-request diagnostic 52833420196 succeeded in 2050 ms. Actual 4.5-second title adapter succeeded with exactly one request in private run 52836107431. No increase to the application deadline or retry loop. |
| Steam | AppID 606160 + ROUTINE title from two sampled pages, 2/2 in private run 52834604947. Verified public API host ported in f647c1aa7d18ff1aaed445b40836cc8a63c1cec1. Not a complete catalog. |
| Wikidata | Direct identity + Russian title with cross-ID checks; 2/2 in public CI run 52835233365. |

Existing RAWG/TMDB and newly registered Steam credentials were used with
explicit owner approval only in the separate private repository
`RHadas/streamer-collection-catalog-test`. No keyed queries invoked a deployed
API or database, no response dumps or keys were stored in Git. Owner previously
confirmed cleanup of the three IGDB/OMDb test secrets; remove only the remaining
`SC_TEST_RAWG_API_KEY`, `SC_TEST_TMDB_API_KEY`, and
`SC_TEST_STEAM_WEB_API_KEY` from the private repository's Actions secrets,
not the actual provider account credentials. Retain the private repo's
sanitized test history. No scheduled jobs or paid services required.
The earlier shared-repo label workflow is not a storage location for reused
working credentials. Do not mix it with the private validation runner.
No more keyed live calls are needed for this specific smoke-test gate.

## Steam full-index safety gate (synthetic rehearsal only)

- Ordinary app Web API key uses the public host tested above. Steamworks
  IStoreService documents ascending IDs and passing the last returned ID as
  the next cursor. Full sync now rejects duplicate, reversed, out-of-range,
  mismatched and non-advancing cursors, and an ambiguous full-page terminal
  response without a continuation flag. Legitimately unnamed items are skipped
  and counted; a malformed row or invalid cursor fails the run. There is no
  retry loop or automatic sync from build/search.
- The CLI requires both `SC_ALLOW_STEAM_INDEX_SYNC=yes` and
  `SC_STEAM_STORAGE_PERMISSION=confirmed` with an eligible key. The second
  value is an operator assertion after documented permission, not a way to
  obtain permission. Do not invoke the real sync with a working key yet.
  Default bounds: 1,000 pages, 1,000 entries per page, 500,000 named rows,
  64 MiB JSON, 500 ms pause between pages; smaller explicit limits in fixtures.
  These are safety caps, not Steam contractual quota or throughput promises.
- Artifact remains a server-private sorted JSON array for backward compatibility.
  Build the entire dataset and validate before a unique same-filesystem temporary
  write and atomic rename, preserving the previous index on upstream or write
  failure. Print only counts, size and SHA-256 after completion; compare output
  to a reviewed manifest before use. Validate shape and size at read, not just
  file presence. The cold read is still synchronous and only locally benchmarked;
  process caches immutable deployed artifacts. There is no evidence of real
  catalog completeness from a synthetic or one-page probe.
- Synthetic 100,000-entry complete sync; 100 paginated fixture requests;
  simulated malformed order, cursor jumps, missing continuation, empty initial
  page, rate limit, page/row/byte caps, previous-artifact integrity and no temp
  leftovers. These tests use no provider keys, HTTP traffic, databases or Vercel.
- Before a full real sync: confirm Steam catalog/storage/refresh and artwork
  rights for Streamer Collection; use an owner-controlled isolated runner,
  agree a bounded request/size budget and storage target. Review the manifest
  and packaging before enabling Steam. Owner decides public and monetized use.
  Never commit provider data or deploy the generated index in this cycle.

## Provider activation status

Successful smoke tests are not commercial approval. RAWG's current plan page
and published API terms disagree on free commercial access; obtain written
clarification. IGDB's official FAQ offers free commercial API access via the
partnership and user-facing credits; contact the partner program before
monetized use. TMDB developer access and OMDb's CC BY-NC 4.0 are limited to
non-commercial use absent an appropriate separate grant. Steam Web API terms
limit authorized end-user distribution to personal use, and permitted storage
and third-party cover rights need verification. Wikidata CC0 applies only to
structured data, not linked artwork. No direct IMDb or Kinopoisk scraping.
Keep all new optional sources disabled until these rights, attribution,
storage and operational gates are satisfied. Existing sources and moderation
build unchanged; resolve legacy provider licensing before monetization, too.
