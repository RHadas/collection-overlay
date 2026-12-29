# Owner collection management — 2026-12-29

Base: main 1c8b9def9c610e80792cd28bd49b782daba72a4f, the validated Hosted Test backend.

## Changes
- Owner-only selected-channel scope shared by collection CRUD and smart import. Without explicit scope, Creator requests continue to use the signed session's channel. Explicit scope requires configured owner identity, approved owner role and an existing target account. Every query is constrained by the selected Twitch ID; deletion and editing additionally require the item UUID. Legacy owner edit/read calls use the same validated handler.
- Admin: manual add, RAWG/TMDB search (active category), duplicate indication, edit, confirmation before delete, TXT/CSV/JSON upload, import summary. Disable channel switching while loading/writing; clear stale results/editor on channel or category change. Server-side uniqueness and smart import remain active.
- Admin HTML only: forbid embedding and caching; keep Twitch viewer/config CSP and packaged assets unchanged.

## Verification
- 67/67 Node tests on local Node 24, including mocked database endpoint tests for CRUD, import, isolation, unauthorized targets, origin rejection and legacy compatibility.
- Syntax checks pass. Production dependency audit: 0 known vulnerabilities.
- Chromium smoke (mocked Twitch and external APIs): viewer search, iframe and config, creator import/access states, owner gate and selected-channel manual/catalog add, edit, delete, CSV import, category switch, stale-target reset; no uncaught browser errors.
- Live database read-only: 4 application/rate-limit tables have RLS enabled; anon/authenticated have no direct SELECT/INSERT/UPDATE/DELETE privileges. Supabase security advisor returned zero findings. No migration or writes to live database.
- Vercel deployed main matches base commit; build logs confirm Node 22.x selected from package.json despite dashboard project setting 26.x.
- Environment metadata: production required variables present; session secret has separate targets, but Supabase URL and service-role key and several catalog/OAuth variables are configured for both production and preview. Actual values not retrieved. Preview must not be assumed isolated; use separate database and credentials before testing destructive changes in Preview. No env values changed.
- GitHub main has active ruleset requiring pull request, validate status and no force-push.

## Remaining checks
Real Twitch/production owner session, upstream catalog responses, and actual viewer display after a real write need authorized live verification. Existing import limit is 40 titles/request, 200 KB. Existing hosted component assets need no re-upload for these backend/admin changes. Stateless sessions and legacy GitHub JSON workflow remain separate security follow-ups; application is not claimed to be fully penetration-tested.
