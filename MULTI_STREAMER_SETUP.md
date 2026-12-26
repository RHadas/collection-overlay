# Streamer Collection — multi-streamer platform setup

## Runtime
Vercel Node.js serverless functions under /api. The Twitch Extension viewer and broadcaster configuration read approved-channel collections from Supabase through the same public read-only Vercel API. GitHub JSON lists remain as a rollback backup only; they are not used by the live Extension.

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
Do not use a deployment-specific Vercel URL (the random URL that changes on each redeploy) for OAuth, and do not reuse the previous `feature/multi-streamer-platform` Preview host. For this test cycle, use the stable Preview domain assigned by Vercel to the `test/twitch-current-build` branch:

`https://<test-branch-preview-domain>/api/auth-callback`

Set that exact callback in the Vercel Preview environment as `TWITCH_REDIRECT_URI` and register the same exact URL in the existing Twitch Extension's OAuth Redirect URLs. The branch's stable domain must be taken from the Vercel deployment details; never substitute a guessed or deployment-specific URL.

The OAuth start route automatically redirects requests from deployment-specific Preview URLs to the callback host before creating the state cookie. This keeps the OAuth state cookie and callback on the same host. Always open the creator dashboard through the same stable test-branch Preview domain when testing.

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

Before enabling public sign-ups, configure the environment variables and deploy a Preview. Test owner login, a second Twitch account application, approval, per-account data isolation, import and suspend/revoke flows. The Twitch Extension viewer (`index.html`) and broadcaster configuration (`config.html`) use the same read-only `/api/extension-collection` endpoint. On GitHub Pages they call `https://collection-overlay.vercel.app`; on a Vercel Preview domain they call that Preview origin. For Twitch Local Test, append `?api_base=https://<preview-domain>` to both the viewer and configuration paths to test the current Preview API rather than Production. The override accepts only the production API host or this project's Vercel Preview domains. The endpoint returns data only for a channel whose access status is `approved`.


## Request protection
All state-changing API routes (`POST`, `PUT`, `DELETE`) validate the browser `Origin` against the request host and forwarded protocol. Requests with a missing or mismatched origin are rejected. Keep the creator console and API on the same origin; do not proxy these routes through an unrelated domain.


## Production cutover requirements
- Set `TWITCH_REDIRECT_URI=https://collection-overlay.vercel.app/api/auth-callback` in the Vercel Production environment and register that exact callback in the Twitch Developer Console. Keep the stable Preview callback registered separately.
- Confirm every required server-only environment variable is present in the Production scope before deploying. Never paste secrets into chat or commit them to GitHub.
- Configure suitable Vercel Firewall/rate-limit protection for public API routes before broad public launch. The extension collection endpoint exposes only public collection content for approved channel IDs; it never exposes account or administrative records.
- Review `/privacy.html` and the public launch/legal wording before enabling open sign-ups.


## Preview security hardening
Collection create/update and catalog import validate titles, HTTPS cover URLs and metadata size. The Creator Console and Twitch overlay escape image URL attributes and legacy cover values are sanitized before mapping. Vercel adds baseline security headers and a CSP compatible with the current inline-script UI; because the current pages still use inline scripts, this CSP is not a strict nonce-based policy.

The GitHub Actions workflow runs a production dependency audit. Before public launch, configure Vercel Firewall rate limits for authentication, catalog search, imports, collection mutations and the public read-only extension endpoint. The application now uses a shared Postgres-backed fixed-window limiter for OAuth start/callback, catalog search, imports, collection reads/writes, owner administration, session probes and the public Extension endpoint. Keys are HMACed with SESSION_SECRET; raw IP addresses are not stored. The database function is SECURITY INVOKER, has an empty search_path, and is executable only by service_role. If the limiter database call fails, protected endpoints fail closed with HTTP 503. Keep Vercel Firewall rate limits enabled as a second independent perimeter layer; do not rely on the application limiter alone for volumetric DDoS protection.


## Database rate limiter
The private.api_rate_limits table stores HMAC bucket keys and fixed-window counters. The public.consume_api_rate_limit function is SECURITY INVOKER with search_path empty; execution is revoked from PUBLIC, anon and authenticated and granted only to service_role. The private schema is not intended to be exposed through the Supabase Data API. The corresponding SQL migrations live in supabase/migrations/.


## Twitch Extension CORS
The public read-only Extension API allows only the configured GitHub Pages origin, this project's Vercel Preview domains, Twitch Extension origins under `*.ext-twitch.tv`, and the documented Twitch Local Test localhost origins. It does not allow arbitrary origins. Twitch Developer Console must also include the API host in the Extension's URL Fetching Domains allowlist.
