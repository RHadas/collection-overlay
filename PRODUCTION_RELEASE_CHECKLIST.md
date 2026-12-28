# Production release checklist — Streamer Collection

Status: RELEASE CANDIDATE ONLY. No production merge or Twitch Extension path changes until the owner explicitly approves. See RELEASE_AUDIT_2026-12-28.md for current evidence.

## Implemented and confirmed on Preview
- [x] Twitch OAuth login for the owner account.
- [x] Owner account is recognized from the configured Twitch user ID.
- [x] Creator Console loads the authenticated account's collection.
- [x] RAWG game search and TMDB movie search.
- [x] Add, edit, delete, and persistence after refresh.
- [x] TXT bulk import with skip/update handling.
- [x] Owner application/streamer control UI and API routes are implemented.
- [x] Same-origin Origin validation added to state-changing API routes.
- [x] Vercel Preview deployment and GitHub Actions validation pass, including automated mapping and channel-approval/isolation tests.

## Preview security hardening added
- [x] Validate collection titles, cover URLs (HTTPS only), and bounded metadata on create/update.
- [x] Apply the same validation to catalog imports before database writes.
- [x] Escape cover URL attributes in Creator Console and overlay rendering; sanitize legacy cover metadata.
- [x] Escape viewer search text before HTML rendering.
- [x] Add baseline Vercel security headers and Content Security Policy.
- [x] Add regression tests for malicious image URLs, title/metadata limits and unsafe legacy covers.
- [x] Add production dependency audit to GitHub Actions.
- [x] Enable GitHub Ruleset protection for `main` and `feature/multi-streamer-platform`: PR required, `validate` required, up-to-date branch required, conversation resolution required, and force pushes blocked.
- [ ] Optionally enable branch deletion restriction for the two protected branches; it is not part of the current ruleset.

## Production blockers

The original owner collection contained 12 games and 11 movies. The two Preview test entries (Hades and The Matrix) were retained. The live Supabase inventory was rechecked on 25 December 2026 and currently contains **14 games and 12 movies** for the owner. The second streamer account currently has 0 games and 0 movies.
- [x] Add a public, read-only collection API for approved Twitch channel IDs.
- [x] Connect the Twitch Extension viewer (index.html) to that API; preserve the current empty/denied state for channels without approved access.
- [x] Map Supabase records to the existing Extension item shape (title, cover, tags, rating, description, metadata) without losing search/detail behavior.
- [x] Migrate the current owner collection from lists/461390249.json (12 games and 11 films) into Supabase, preserving all existing metadata.
- [x] Reconcile the two Preview test records: retained Hades and The Matrix as owner collection entries; both are included in the verified Supabase totals.
- [x] Complete one real second-account Twitch OAuth + owner approval lifecycle on Preview (LEV_BRITVAAA, Twitch ID 261668726; owner approved; pending application cleared).
- [ ] Complete the second-account CRUD smoke test: add/edit/delete a game and film, verify persistence after refresh, TXT import and duplicate handling, suspend/revoke access, and confirm overlay visibility. This requires the second streamer to return.
- [ ] Verify Production Vercel environment variables without exposing secrets. Use a unique random SESSION_SECRET of at least 32 characters.
- [ ] Set Production TWITCH_REDIRECT_URI to https://collection-overlay.vercel.app/api/auth-callback and register that exact callback in Twitch Developer Console. Keep the Preview callback separately registered.
- [ ] Verify RAWG/TMDB and Supabase secrets exist in Vercel Production scope, not only Preview.
- [x] Add a draft privacy notice and link it from sign-in.
- [x] Add shared Postgres-backed application rate limits for OAuth, catalog search, import, collection reads/writes, owner administration, session probes and public Extension reads; fail closed if the limiter is unavailable.
- [x] Store only HMACed rate-limit bucket keys in a private Supabase schema; restrict function execution to service_role and add regression tests.
- [ ] Configure Vercel Firewall/rate limits as a second perimeter layer for authentication, search, import, collection mutations and public Extension reads before public sign-ups. Application limits do not replace volumetric DDoS protection.
- [ ] Owner review of privacy/legal wording.

## Release sequence (only after approval)
1. Complete the remaining manual second-account, Production environment, callback, privacy and rate-limit checks.
2. Back up the current GitHub JSON lists and verify the Supabase migration counts and content.
3. Configure Production environment variables and Twitch OAuth callback.
4. Obtain explicit owner approval to merge the current release-candidate PR.
5. Verify the Vercel Production deployment and API smoke tests.
6. Only then update the Twitch Extension viewer path/source if required and test the live extension.
7. Keep the previous Vercel deployment and GitHub JSON backup available for rollback.
