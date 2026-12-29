# Streamer Collection — Media Center

A separate, owner-only publishing service. It does not change the R9 Twitch extension, Twitch OAuth, collection API or production database.

- Source is maintained on the feature/media-center branch.
- Deploy **only this directory** to the dedicated Vercel project streamer-collection-media. Do not deploy it to collection-overlay.
- The canonical URL is https://streamer-collection-media.vercel.app. API access fails closed outside that project and canonical host.
- Dedicated Supabase project: npdgmelpfwgghqkofqev. Use only its server-side secret key. The migrations in supabase/migrations are already applied to that database. No migrations are performed against the Twitch database.
- Production environment variables: TELEGRAM_BOT_TOKEN, TELEGRAM_CHANNEL_ID (@StreamerCollection), MEDIA_CENTER_ADMIN_SECRET (random >=32 characters), MEDIA_SUPABASE_URL, MEDIA_SUPABASE_SECRET_KEY, CRON_SECRET. Never commit or log values.
- The owner signs into Media Center and connects the webhook. Verify the bot and channel are correct, then generate a 10-minute single-use pairing command in the interface and send it in a private DM to the bot. Only the paired account may approve/reject.
- Each notification contains the exact publication text/image and approval/rejection buttons. Editing invalidates previous buttons. The database atomically claims approved posts before Telegram delivery. Uncertain delivery must be reconciled manually in the channel; it is never retried automatically.
- The free daily cron sends at most one due review request, never a public post. Release-only posts need explicit confirmation from the owner that Twitch has launched, then ordinary Telegram approval.
- The eight seed drafts contain public-facing copy, no internal links or secrets. Real screenshots may be attached by forwarding a photo to the paired bot and adding its file identifier to a draft. No source code or build archives are channel content.
- AI-generated drafts may be inserted into the isolated queue, with status=draft, review_after set for owner approval, and an exact-body SHA-256 fingerprint. A news generator must not set published status, release_confirmed, or send messages itself.
- Run npm ci --ignore-scripts --no-audit --no-fund, npm run check, npm test, node scripts/build-public.js. The only static file is index.html; API, secrets, SQL and source files are not included in static output.
