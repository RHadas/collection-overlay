# Streamer Collection — final release-candidate audit (R6)

Base: main `f33365591bf38dc8930980857d498367eed10a72`, R5. Hosted Test backend (Vercel canonical domain); no public Twitch submission or release.

## Findings and remediation

| Finding | Result |
|---|---|
| Stateless seven-day cookie could be replayed after logout | Private service-role-only session registry stores SHA-256 of random 256-bit session IDs; `__Host-` Secure/HttpOnly/SameSite=Lax cookie, server check at every authorized request, explicit logout revocation. Prior R5 cookie invalidated on update; log in again. |
| User-specific rate limit bucket reset when network address changed | Authenticated quotas keyed by signed Twitch ID; anonymous quotas by HMACed IP. Fail closed if DB limiter unavailable. |
| Public Vercel served server source, tests, SQL and old JSON | Explicit `public-build` output with 10 frontend files, separate API functions; internal files no longer in static output. Verify HTTP after deployment. |
| Legacy master panel accepted GitHub PAT and catalog keys | Removed obsolete live JSON archive interface; old version remains in Git history, existing JSON files/data remain. Live operations use server-only credentials. |
| Potential external-image tracking, unexpected protocols and host redirects | Strict known HTTPS cover hosts (RAWG, TMDB, Steam CDN), no credentials/ports/query/hash; CSP and referrer restrictions, old stored unsupported covers hidden without deleting data. |
| Steam purchase-page external link in old Twitch client | Removed link from release frontend and null public appid while keeping stored ID and Steam CDN cover fallback; old client no store link. Review policy 4.6.3. |
| Missing verified author on publicly displayed user comment | Server derives author from signed Twitch login, ignores forged fields; DB column and moderator RPC support attribution and clearing; legacy reviews not assigned invented authors. |
| Arbitrary metadata could break public mapper | Filter strictly typed bounded strings and arrays before viewer; reject malformed public channel parameter before DB. |
| Creator dashboard could be framed | Deny framing on Creator and Admin; viewer/config remain embeddable. |
| Catalog attribution | Added visible RAWG and TMDB links and required TMDB notice; **approved TMDB logo asset still must be obtained/verified** before submission (official site returned 403 from available environment); confirm API license and branding. |

## Evidence

- 103/103 Node tests (R6), syntax checks, npm dependency audit zero reported vulnerabilities, heuristic scan of current source found no embedded secret signatures (not a history/secret-rotation audit). Browser smoke Chromium 15/15 with mocked Twitch/HTTP; real OAuth role validation requires actual accounts.
- SQL migration `20261229021559_release_session_revocation_and_review_author` applied. Service-role SQL rollback tests: issue, verify, deny cross-account, reject replay after revoke, check anon/authenticated execution denied; moderator insert attribution, preserve after unrelated edit, clear, deny after revoke. All synthetic records rolled back. Existing 29 items and 3 streamers unchanged at audit baseline.
- Supabase security and health advisors clear; performance advisory INFO for new unused expiry index (expected with no live sessions; retained for cleanup at growth). RLS and direct permissions checked for all prior public/private tables; new private session table RLS and service-role only grants. Migration ledger matches.
- Vercel environment variable metadata checked (all required keys present for production, secret variables sensitive, no values inspected); GitHub rule active, no force push, PR required, validate required. Node engine 22 pinned even though project default 26. Default Vercel firewall applies, no custom WAF rule; do not activate paid services without owner confirmation.
- Local-only simulated public handler load (100 items per response): 10/10 ~10 ms, 100/100 ~46 ms, 1000/1000 ~923 ms total. Database/transport mocked; not a claim about actual provider capacity. No stress traffic sent to live shared service. Repeat real staged load with plan quotas and latency monitoring; assess collection pagination above default PostgREST row limit, caching and backups/restoration before high-volume expansion.

## Submission gates (not completed by automation)

1. Re-login R6 via Twitch owner and at least one other streamer, actual moderator login/consent/grant/edit/revoke; viewer on real Hosted Test, check independent account and real Twitch CDN client, test mobile only if enabled. No public release authorized.
2. Package **latest** extension assets; upload new ZIP in Local Test, return to Hosted Test, retest. Verify exact CSP URL allowlists; include RAWG/TMDB/Steam CDN image domains and configured EBS, Google fonts, helper as needed. Ensure the real component controls do not duplicate Twitch native chrome (rule 2.10).
3. Manual streamer approval is intentional. Reviewer uses Twitch-owned test account and must be able to configure extension. Decide and document reviewer onboarding/approval approach with owner; no bypass and no shared passwords. Provide reviewer support contact.
4. Provide approved TMDB logo in credits (not generated or approximated); verify provider terms incl. RAWG/TMDB usage limits; public use must comply with provider licensing and Vercel plan. Check approved assets, description, screenshots, support email, privacy policy and terms. Owner/legal review as needed. Review moderation policy 7 for user content and account deletion process.
5. Confirm operational limits, backup schedule/recovery test, real load test at safe scale, consider additional WAF rate limit only after confirming plan costs and desired thresholds. Existing DB-based rate limiting is not volumetric DDoS protection.
6. Submit for Review only after explicit owner approval and successful end-to-end testing. Release only after Twitch approval and owner confirmation.

Official references: https://dev.twitch.tv/docs/extensions/review ; https://dev.twitch.tv/docs/extensions/review/guidelines-and-policies ; https://dev.twitch.tv/docs/extensions/review/submission-best-practices ; https://rawg.io/tos_api ; https://developer.themoviedb.org/docs/faq ; https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting .
