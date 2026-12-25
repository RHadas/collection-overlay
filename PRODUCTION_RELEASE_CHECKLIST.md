# Production release checklist — Streamer Collection

Status: NOT READY FOR PRODUCTION. Preview only. Do not merge PR #6 or change Twitch Extension paths until every blocker below is resolved and the owner explicitly approves release.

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

## Production blockers

The owner collection migration was applied to Supabase: 12 games and 11 movies imported from `lists/461390249.json`. The two Preview test records (Hades and The Matrix) were preserved, not deleted. Current owner total in Supabase is therefore 13 games and 12 movies.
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
- [ ] Owner review of privacy/legal wording and configure Vercel Firewall/rate-limit controls before public sign-ups.

## Release sequence (only after approval)
1. Complete the remaining manual second-account, Production environment, callback, privacy and rate-limit checks.
2. Back up the current GitHub JSON lists and verify the Supabase migration counts and content.
3. Configure Production environment variables and Twitch OAuth callback.
4. Obtain explicit owner approval to merge PR #6.
5. Verify the Vercel Production deployment and API smoke tests.
6. Only then update the Twitch Extension viewer path/source if required and test the live extension.
7. Keep the previous Vercel deployment and GitHub JSON backup available for rollback.
