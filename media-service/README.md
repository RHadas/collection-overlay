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
- On-demand reviews: the isolated database administrator can request a specific non-release draft without the owner signing into Media Center. For example, as the database administrator only:
  `select sc_media_private.request_review(id,revision) as request_id from public.sc_media_posts where seed_key='example' and status='draft' and not release_only and not release_confirmed;`
  The request is asynchronous (pg_net). Inspect only the bounded response for the returned request_id: `select status_code,timed_out,left(content,300) from net._http_response where id=<request_id>;`. A 200 response with `delivery:"owner"` means Telegram returned the matching private chat message. Do not retry an uncertain result or invoke channel publication; only the owner may approve. Already-pending and release-only drafts are ineligible. A definitive preview rejection restores the previous state; an uncertain result remains pending for manual reconciliation.
- The dispatch endpoint accepts only an HMAC signature over the exact draft ID, revision and short-lived timestamp. The independently provisioned production-only `MEDIA_DISPATCH_SIGNING_KEY` is derived from two shares, one encrypted in Vault and one in the postgres-only, RLS-denied private schema. Supabase-managed extension grants remain outside the Data API; the private share and function are inaccessible to anon, authenticated and service_role. Do not expose the private schema or include any key material in source, logs, or messages.
- The eight seed drafts contain public-facing copy, no internal links or secrets. Real screenshots may be attached by forwarding a photo to the paired bot and adding its file identifier to a draft. No source code or build archives are channel content.
- AI-generated drafts may be inserted into the isolated queue, with status=draft, review_after set for owner approval, and an exact-body SHA-256 fingerprint. A news generator must not set published status, release_confirmed, or send messages itself.
- Run npm ci --ignore-scripts --no-audit --no-fund, npm run check, npm test, node scripts/build-public.js. The only static file is index.html; API, secrets, SQL and source files are not included in static output.

### 2026-12-30 Stage II checkpoint (draft only)
- Telegram 5xx, rate limit, timeout, malformed success or ambiguous negative responses are **uncertain**, never a safe automatic retry. Restore the draft only on a matching definitive 4xx Telegram rejection. Bot and target channel identity are checked in parallel before verifying posting rights, without caching authorization.
- Seed copy without visual evidence is announcement copy, not a purported demonstration. Existing database drafts are intentionally untouched. The owner continues authorizing publication in Telegram.
- 18 local tests pass, including ambiguous response classification; no real Telegram calls or database changes. UI and scheduling integration tests with an isolated environment remain pending. A fixture-only offline UI is available from the Catalog V2 builder, with this local directory passed via `--media`.

### Stage II locale follow-up (owner fixture feedback)
Localizes the Media Center header/owner-only label in both directions, keeps the locale switch compact, and formats scheduled review dates according to UI locale while retaining the Moscow time zone. Draft text is not translated. No change to approval workflow or real Telegram state.

### Owner fixture feedback — instant language switching
The language switch now relocalizes the existing document without confirmation, navigation, or a fresh API request. It preserves the in-memory owner session, draft form values, and current queue page. Only UI strings are translated. Publication approval and security behavior are unchanged.

### Stage II: synthetic concurrency checkpoint
The existing private approval flow is now rehearsed with 100 overlapping
owner-preview dispatches and 1,000 repeated approval callbacks against the
in-memory conditional-update fixture. Each must produce only one mock send.
A 10,000-row synthetic queue must retain 50-row paging (51 fetched to detect
the next page) and the existing 150-row legacy API cap. These are logic/race
tests, not real Telegram throughput or a load test against Supabase.
No bot, scheduler, webhook, credentials, production database or hosting
configuration is changed by running these tests.

### Stage II V6: duplicate verification and isolated SQL
A Telegram approval now wins the exact pending status/revision update before
performing external channel checks. Only the winner verifies bot/channel
and attempts publication. If verification fails before sending, the same
pending revision can be restored; if restoring fails the row remains sending
and cannot auto-retry. No retry is automatic following an attempted send.
The draft queue index is review-only. A disposable PostgreSQL fixture exercises
32 independent conditional claims, 10,000 synthetic queue rows, service-only
ACLs and refusal to retry stale/uncertain rows. Vault, pg_net, external Telegram
and the actual Media Center database are deliberately not involved.

### Stage II V8: passive diagnostic and recovery drill

`GET /api/media?health=1` is an explicit, owner-authorized read-only snapshot of
the uncertain count, sends stuck in `sending` for over five minutes, and due
non-release draft count. It makes three count-only queries in parallel with
a one-second deadline and returns no post text or identifiers; no Telegram
calls or automatic retries. If unavailable, it returns 503 with
`{"ready":false}`. It is not a continuous monitor and does not change the
current queue UI or scheduled posting. Use manual reconciliation for any
delivery with uncertain outcome.

The isolated SQL workflow now backs up and restores its own synthetic
10,003-post fixture to a second disposable database, verifies uncertain
status/revision, the scheduled draft, the published message marker and role
permissions. No Vault/pg_net, production dispatch credentials, bot or real
database is involved. Do not treat this synthetic restore as a backup of
the live Media Center; live backup/recovery and separate test-bot end-to-end
verification remain explicit release gates.

### Stage II V9 release rehearsal

No Media Center feature or production code change. Added endpoint boundary
regression coverage for host/environment, same-origin admin writes, owner
authorization, cron/webhook/dispatch credentials, read-only queue diagnostic
and denial when rate limited. Test credentials and mocked network only.
Disposable backup/restore now also compares whole synthetic row content
across posts, settings and rate-limit tables; no real records, Vault or pg_net.
The isolated bot/hosted infrastructure and owner-approved release remain gates.


### V9 PostgreSQL major-version alignment

The existing PostgreSQL 16 isolated queue/claim/migration/restore rehearsal passed. The review-only CI container now uses PostgreSQL 17 to match the previously observed major version of both hosted Supabase projects. The synthetic fixture still does not verify Supabase-managed Vault/pg_net, database grants or Telegram connectivity on hosted infrastructure. The existing bot, webhook, schedules, working databases, deployment and secret settings remain untouched. No new service or paid plan is required; any real end-to-end bot check must use an independently provisioned test bot and isolated database, not the live channel or webhook.
