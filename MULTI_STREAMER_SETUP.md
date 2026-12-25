# Streamer Collection — multi-streamer platform setup

## Runtime
Vercel Node.js serverless functions under /api. Existing Twitch Extension pages and JSON lists remain untouched.

## Required Vercel environment variables
- SUPABASE_URL
- SUPABASE_SERVICE_ROLE_KEY (server-only; never expose to browser)
- SESSION_SECRET (random 32+ byte secret)
- TWITCH_CLIENT_ID
- TWITCH_CLIENT_SECRET (server-only)
- TWITCH_REDIRECT_URI = https://YOUR-VERCEL-DOMAIN/api/auth-callback
- OWNER_TWITCH_ID = 461390249
- RAWG_API_KEY (server-only)
- TMDB_API_KEY (server-only)

Register the exact Twitch OAuth Redirect URL in the Twitch Developer Console. Use the same Twitch application Client ID and secret in Vercel. OAuth uses authorization-code flow and validates the returned profile against Twitch Helix.

## Routes
- /streamers.html — creator sign-in and dashboard
- /platform-admin.html — owner-only approvals and streamer access
- GET /api/auth-twitch — starts Twitch OAuth
- GET /api/auth-callback — verifies OAuth state, exchanges code and reads Twitch profile
- GET /api/me, POST /api/logout
- GET/POST/PUT/DELETE /api/collection
- POST /api/import — TXT bulk import with skip/update duplicate mode
- GET/POST /api/admin — owner-only application review and access management

## Security notes
All collection reads/writes go through server functions using the Supabase service-role key. Public browser roles have no grants on the platform tables. The server verifies its signed HttpOnly session cookie on every protected request and checks the approved status on every collection request. The service-role key, Twitch client secret and RAWG/TMDB keys must only exist in Vercel environment variables.

Before enabling public sign-ups, configure the environment variables and deploy a Preview. Then test owner login, a second Twitch account application, approval, per-account data isolation, import and suspend/revoke flows. Do not point the Twitch Extension at these pages; the existing Extension stays separate.
