# Streamer Collection — release audit, 2026-12-28

Base main: e13f8bc1105e49f29a363d922478815045be4b42 (PR #17). Repository had 20 branches and 8 open PRs at the start. No branches or PRs have been deleted, closed, or merged.

## PR consolidation

| PR | Assessment |
|---|---|
| #11 | Ordered batch persistence and duplicate protection superseded by main's automatic import; preserve behavior with regression tests. |
| #12, #15 | API and batch code already identical to main; older classifier lost Cyrillic, older Creator UI had manual text input. Keep newer main and harden it. |
| #13 | Standalone governance dashboard superseded by the integrated owner admin; original branch retained. |
| #14, #16 | Ancestors of main (0 unique commits). |
| #18, #19 | Unique Actions upgrades; combined in candidate, along with lockfile, Node 22 and main push validation. |

## Fixed in candidate

- Viewer fuzzy search now filters active games/films tab before scoring; preserves selected-tab style and transliteration. Relative asset paths work on hosted extension paths; loading, malformed responses, stale requests and timeout states handled. No demo data leaks into an embedded viewer.
- Creator file import is one button, supporting TXT, CSV and JSON title lists (40 records per request). Ambiguous catalog matches reported; existing user-added metadata, titles, covers and ratings are preserved by enrichment. Existing database title and external identity constraints remain. JSON Creator import is a title/type list, not a full metadata restore; legacy admin retains full JSON import.
- Owner admin: corrected nonexistent DOM ID preventing initialization; owner session gate, owner can select their own live collection, no persisted browser credentials, escape legacy markup, prevent stale collection editor from targeting another streamer, corrected file extension validation. Legacy JSON editing is preserved separately and should not be confused with the live Supabase collection.
- OAuth: friendly missing-config error, stronger signed-session validation, no pending request automatically created by suspended streamer; validates redirect configuration. This does not populate missing Vercel secrets.
- Collection DELETE returns not found for missing/foreign IDs; type changes detach old catalog identity; duplicate update returns conflict. Public overlay only maps known fields.
- CI: Node 22 target, exact Supabase dependency + lockfile, npm ci, syntax checking of browser inline scripts, workflow runs on main pushes. Local tests run on Node 24 (environment runtime).

## Supabase read-only audit

Project healthy (3 public tables, all RLS enabled). 3 streamers, 2 applications, 29 collection rows: owner 14 games + 12 films, other channel 1 game + 2 films. Service role only grants/policies, private rate-limit table, RPC not executable by anon/authenticated, unique indexes on channel/type/title and external identity, 6 applied migration versions matching repository. Security/performance/health checks complete, no findings returned. No DB data/schema modifications or writes performed.

## Test evidence

- Baseline 49/49 Node tests.
- Candidate 57/57 Node tests; syntax checks for server and browser including inline scripts; npm audit: 0 vulnerabilities; git diff --check clean.
- Chromium local smoke with mocked Twitch helper and API: desktop type-scoped fuzzy search, iframe viewer, config counts, Creator CSV request, pending and unregistered account states, owner-only admin and own collection selection, no uncaught browser errors. The test originally discovered the missing DOM ID and passed after the repair.
- Real Twitch Local Test, OAuth exchange, RAWG/TMDB upstream requests, Vercel production env and actual production end-to-end are not verified by mocked browser testing. No new Vercel deployment requested; audit branch is excluded from automatic deployment via vercel.json. Confirm integration behavior and deployment status separately.

## Release blockers

1. Configure Production Vercel env (Twitch client ID/secret, callback https://collection-overlay.vercel.app/api/auth-callback, random SESSION_SECRET >=32 chars; verify Supabase URL/service role, RAWG/TMDB keys, owner ID). Do not share secret values in chat. Register callback in Twitch console. Existing reported missing config cannot be fixed by code alone.
2. Review GitHub checks; confirm Vercel runtime Node 22. Check branch protection before merge.
3. One intentional Preview (if needed) with matching Preview OAuth callback, then live Twitch Local Test: config, overlay, two streamer accounts, CRUD/import, approval/suspend/revoke and mobile behavior; verify public collection responses.
4. Production only after owner approval. Preserve existing PRs/branches until their unique content is reviewed and release confirmed; retire redundant branches afterward.
5. Remaining risks: owner legacy GitHub JSON workflow still depends on manually supplied credentials and CSP/branch protection; prefer the live editor and migrate legacy tools in a future dedicated change. Existing title uniqueness cannot distinguish same-title remakes within one category; importer reports ambiguity instead of merging those silently. Stateless sessions are not server-revocable individually; access checks still enforce account status. No claim of full penetration test or zero security risk.
