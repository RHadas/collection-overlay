# Stage II V8 — operations rehearsal (draft, no rollout)

## Isolation and verification

- The CI SQL service creates only `sc_catalog_fixture` and
  `sc_catalog_restore_fixture`. PostgREST v12.2.12 is attached to the disposable
  Docker network, with an ephemeral loopback port and fixture-only signed JWTs.
  `scripts/test-stage2-postgrest.sh` refuses an arbitrary database URL.
  Tests use the locked Supabase JS dependency and exercise HTTP data access,
  service-role permissions, invalid signatures, moderator revocation,
  optimistic control revisions, limit/health RPCs, legacy viewer response and
  1,000-row paging with a 500-row PostgREST limit. This is not a full hosted
  Supabase emulator: Auth, gateway configuration, Vault, pg_net, WAN latency,
  real OAuth and actual Twitch rendering remain separate gates.
- Supabase now requires explicit grants for new public tables:
  https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically
  Review each new table's RLS and service-role grants; never grant public access
  just to fix a REST error.
- Unit and fixture tests are not evidence of live provider availability.
  The CI Wikidata direct-ID and RU title probes use public data and make at most
  four network requests per invocation (normally one and two, respectively).
  A failed optional live probe is an open contract gate, not a passed test.
- For RAWG, IGDB, Steam, TMDB and OMDb use separately authorized test credentials,
  not Vercel production env. On an isolated runner set
  `SC_TEST_LIVE_CATALOG=yes` and the matching `SC_TEST_<PROVIDER_KEY>` input
  listed in `scripts/live-catalog-smoke.cjs`. Run each provider separately.
  Logs contain only outcome and request count, not the credential.
  Recheck provider terms/rate limits against the exact release use; IMDb
  cross-ID linking is not an IMDb API license; Kinopoisk remains unapproved.
- No hosted resources are created; no deployment, migrations on real data,
  production secrets, bot, external automation or Twitch configuration changes.

## Monitoring and costs

Owner-authenticated `GET /api/admin?feature_controls=1&catalog_health=1`
returns a sanitized `health.alerts` list. Codes only, not titles or error
messages. No active provider polling: normal catalog operations supply metrics,
and status/limit reads run in parallel with a 750 ms read deadline. Controls
fall closed if their read is unavailable; legacy providers are not switched
off by the Catalog V2 master gate. An empty alert list means no known issue,
not proven uptime. A failed or old observation is not a continuous outage.

| Code | Interpretation and operator action |
| --- | --- |
| MONITORING_DISABLED / MONITORING_UNAVAILABLE | Intentional opt-out or missing/unreachable migration; review with owner. |
| DISTRIBUTED_LIMITS_DISABLED / DISTRIBUTED_LIMITS_UNAVAILABLE | Check configured rollout gates; unavailable shared admission blocks new outbound provider work. |
| STEAM_INDEX_NOT_READY | Verify approved offline index artifact before enabling Steam. |
| DAILY_BUDGET_NEAR | Internal UTC allowance at least 80% used; assess usage before tuning. |
| DAILY_BUDGET_EXHAUSTED | Internal cap reached; do not bypass or automatically raise budget. |
| PROVIDER_COOLDOWN | Honor shared cooldown from upstream throttling. |
| NO_RECENT_OBSERVATION | Unknown/idle; no probe result within 15 minutes. Not an outage. |
| RECENT_PROVIDER_FAILURE / RECENT_RATE_LIMIT | Last observation failed or was limited; investigate only when recent. |

Do not schedule constant live calls. Refresh the owner panel when needed;
if an alerting service is approved later, consume this passive snapshot at a
conservative frequency with dedicated credentials, deduplicate notifications,
avoid noisy idle-source warnings and never log secrets. Do not query
production just to test alert codes. Internal quotas are not provider quotas.
The daily budgets and 80% threshold are conservative operational defaults,
not contractual limits. No paid integrations or automated notifications.

Media PR #32 adds a separate owner-authenticated `GET /api/media?health=1`
snapshot: count of uncertain deliveries, sends stuck longer than 5 minutes,
and due non-release drafts. The report never sends or retries a post.
Before reissuing any uncertain delivery, independently reconcile the actual
Telegram channel. Scheduled/recovered drafts must remain subject to owner approval.
Synthetic backup/restore covers the posts and queue index, not Vault credentials
or production dispatch configuration.

## Before the actual release (all gates required)

1. Wait for Twitch decision. Keep the approved/submitted build and main unchanged.
2. Obtain approval for a separate representative isolated environment and the
   test-only provider licenses/keys. Validate exact hosted grants, migration
   history, actual provider clients, provider terms, quota limits and performance.
3. Rehearse all migrations and restore; confirm RLS, legacy collections,
   review authors, moderator revocation, OAuth/session binding, authorization,
   and real test bot approval in isolation. Keep new gates disabled by default.
4. Only with approval, run one protected Preview and Twitch hosted UI test.
   Determine which extension changes require a new version/review; no guarantee
   of immediate publication.
5. Present the release artifact, backup checks, migration/rollback plan and CI
   evidence. Obtain separate consent for Production/merge/migration and source
   activation. Enable one approved provider at a time; stop on anomalies.
6. On failure, disable the source/master first; preserve existing identities,
   reviews, history and schema. Never apply a destructive down migration when
   V2 records exist; use the guard and verified backup plan in
   `STAGE2_RELEASE_GATE.md`. Stop on ambiguous Media delivery; do not replay.

Telegram Companion (streamer collection editing/admin via Telegram) is reserved
for Stage III. No changes to the current Telegram workflow are implied.
