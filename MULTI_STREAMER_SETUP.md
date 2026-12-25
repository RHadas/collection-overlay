# Streamer Collection — multi-streamer platform setup

## Runtime
Vercel Node.js serverless functions under /api. The Twitch Extension viewer reads approved-channel collections from Supabase through a public read-only Vercel API. The GitHub JSON lists remain as a rollback backup until Production cutover is approved.

## Required Vercel environment variables
- SUPABASE_URL
- SUPABASE_SERVICE_ROLE_KEY (server-only; never expose to browser)
- SESSION_SECRET (random 32+ byte secret)
- TWITCH_CLIENT_ID
- TWITCH_CLIENT_SECRET (server-only)
- TWITCH_REDIRECT_URI = the exact callback host for the current environment + /api/auth-callback
- OWNER_TWITCH_ID = 461390249
- RAWG_API_KEY (server-only)
- TMDB_API_KEY (server-only)

### Twitch OAuth domain rule
Do not use a deployment-specific Vercel URL (the random URL that changes on each redeploy) for OAuth. Use the stable branch-assigned Preview domain:

`https://collection-overlay-git-feature-multi-s-7e930e-mrnovgorodov-2382.vercel.app/api/auth-callback`

Set this exact value in Vercel Preview as `TWITCH_REDIRECT_URI` and register the same exact URL in the Twitch Developer Console OAuth Redirect URLs.

The OAuth start route automatically redirects requests from deployment-specific Preview URLs to the callback host before creating the state cookie. This keeps the OAuth state cookie and callback on the same host. Always open the creator dashboard through the stable branch domain when testing.

## Routes
- /streamers.html — creator sign-in and dashboard
- /privacy.html — creator privacy notice
- /platform-admin.html — owner-only approvals and streamer access
- GET /api/auth-twitch — starts Twitch OAuth on the canonical callback host
- GET /api/auth-callback — verifies OAuth state, exchanges code and reads Twitch profile
- GET /api/me, POST /api/logout
- GET/POST/PUT/DELETE /api/collection
- POST /api/import — TXT bulk import with skip/update duplicate mode
- GET/POST /api/admin — owner-only application review and access management

## Security notes
All collection reads/writes go through server functions using the Supabase service-role key. Public browser roles have no grants on the platform tables. The server verifies its signed HttpOnly session cookie on every protected request and checks the approved status on every collection request. The service-role key, Twitch client secret and RAWG/TMDB keys must only exist in Vercel environment variables. Supabase clients are created inside API request handlers rather than at module load.

Before enabling public sign-ups, configure the environment variables and deploy a Preview. Test owner login, a second Twitch account application, approval, per-account data isolation, import and suspend/revoke flows. The Twitch Extension viewer (`index.html`) uses the read-only `/api/extension-collection` endpoint. On the GitHub Pages-hosted Extension it calls `https://collection-overlay.vercel.app`; when the viewer is opened on a Vercel Preview domain it calls that same Preview origin. The endpoint returns data only for a channel whose access status is `approved`.


## Request protection
All state-changing API routes (`POST`, `PUT`, `DELETE`) validate the browser `Origin` against the request host and forwarded protocol. Requests with a missing or mismatched origin are rejected. Keep the creator console and API on the same origin; do not proxy these routes through an unrelated domain.


## Production cutover requirements
- Set `TWITCH_REDIRECT_URI=https://collection-overlay.vercel.app/api/auth-callback` in the Vercel Production environment and register that exact callback in the Twitch Developer Console. Keep the stable Preview callback registered separately.
- Confirm every required server-only environment variable is present in the Production scope before deploying. Never paste secrets into chat or commit them to GitHub.
- Configure suitable Vercel Firewall/rate-limit protection for public API routes before broad public launch. The extension collection endpoint exposes only public collection content for approved channel IDs; it never exposes account or administrative records.
- Review `/privacy.html` and the public launch/legal wording before enabling open sign-ups.


## Preview security hardening
Collection create/update and catalog import validate titles, HTTPS cover URLs and metadata size. The Creator Console and Twitch overlay escape image URL attributes and legacy cover values are sanitized before mapping. Vercel adds baseline security headers and a CSP compatible with the current inline-script UI; because the current pages still use inline scripts, this CSP is not a strict nonce-based policy.

The GitHub Actions workflow runs a production dependency audit. Before public launch, configure Vercel Firewall rate limits for authentication, catalog search, imports, collection mutations and the public read-only extension endpoint. The app does not yet have a distributed application-level rate limiter, so do not treat in-process throttling or this checklist as a replacement.
