# Streamer Collection — R7 release-candidate delta review

Status: staged code/asset candidate; no production merge, no Twitch review submission and no public release. The previous R6 audit remains the baseline for sessions, RLS, rate limits, API isolation, database migrations, backed-up records and simulated load. This delta does not modify the database schema or migrate existing collections.

## R7 changes verified locally

- Official TMDB SVG retained byte-for-byte; local asset and attribution link/notice in viewer, configuration, creator and admin. RAWG links retained.
- Official support address provided by owner, displayed in dashboards and privacy notice and listed in extension credits. Direct mail link only on standalone web pages.
- Owner-only fixed reviewer provisioning: authenticated Twitch Helix resolves both documented review-channel names; verified distinct Twitch IDs only; ordinary streamer rows; same-origin and owner check; insert-only behavior does not alter existing statuses or reactivate suspended/revoked accounts. No reviewer privilege or master access is granted by name at login. Requires one authenticated owner action after deployment; actual IDs and live status not yet verified.
- Release markers synchronized; internal viewer record-back button distinguished from Twitch native window controls. Standalone layout reserves room for its close button; current component CSS hides standalone launcher/header/close.
- Media kit and contact/privacy fields completed by owner in Twitch Developer Console. Screenshots captured from public R6 standalone interface, not actual R7 Twitch CDN; verify final widget after upload.
- Syntax check and 111/111 Node tests passed; npm production dependency audit reported zero known vulnerabilities, including reviewer provisioning authorization, invalid identity handling, status preservation and release asset tests. Earlier R6 browser smoke used mocks. Current local Chromium executable is unavailable; real Hosted Test is mandatory.
- Client-only ZIP: 6 entries (index, config, viewer, config script, collection-sync, TMDB SVG). SHA-256 e18e5ecdea23f054144dd1be9423b4a541fa569082615e089e55cd5412146ad5. No backend functions, environment files, private backup or database in this archive.

## Provider/review checks

- Twitch review policy requires functional QA before submission; approved accounts can use their own test channels. Owner must verify both actual reviewer access statuses and keep SC activated on arcannof. The English walkthrough is staged in TWITCH_REVIEW_GUIDE_R7.md, conditional on completed preflight.
- RAWG free tier conditions: source hyperlink on every page using RAWG data; published limits include 20,000 API requests/month for free commercial use and eligibility ceilings of 100,000 monthly active users / 500,000 page views. Verify actual usage against the subscribed account. TMDB developer use is noncommercial and requires attribution; commercial use requires a separate license. Vercel Hobby is limited to personal/noncommercial use. No monetization, ads, Bits or auction mechanics are included in this candidate; owner must confirm project use complies with provider terms and recheck before monetization. Cover rights are not represented as a general license grant.
- Twitch moderation rules: only authenticated approved broadcasters and their verified delegated moderators publish collection data; viewer is read-only. Comment author is shown and broadcaster can clear/delete. Support reporting contact exists. Review policy applicability to editable catalog titles/cover URLs and delegated publishing with Twitch; do not claim independent policy approval. Owner should review privacy terms and actual data-disposal practice for applicable law.

Official documentation:
https://dev.twitch.tv/docs/extensions/review
https://dev.twitch.tv/docs/extensions/review/submission-best-practices
https://dev.twitch.tv/docs/extensions/review/guidelines-and-policies
https://rawg.io/tos_api
https://developer.themoviedb.org/docs/faq
https://vercel.com/legal/terms

## Remaining gates

1. PR validate check, owner approval before main merge / canonical deployment. No extra preview deployment.
2. Verify canonical R7 build marker, public list, protected endpoints and local TMDB asset, owner re-login. Click verified reviewer provisioning in Master panel; require both accounts Active, no changes to other channels. If one already exists with pending/suspended/revoked/rejected status, explicitly review it before approving through normal controls. If Helix fails, do not bypass.
3. Upload exactly the R7 ZIP in Local Test, return to Hosted Test. Test config/activate, game and film lists, search, details, credit expansion, data isolation, CRUD/import, real second-channel viewer and delegated moderator grant/edit/revoke. Do not equate 111 automated tests with actual Twitch end-to-end testing.
4. Actual moderator verification is not completed; if a second account cannot test, keep the extension in test or decide on excluding the unverified feature before submission. No claim that Twitch approval is guaranteed.
5. Owner reviews licensing, privacy notice, content moderation/report process, test results and final walkthrough. Verify backups/restoration and provider capacity before expanding usage at scale.
6. Only with explicit owner consent, submit R7 for review. Release after Twitch approval and owner's confirmation.
