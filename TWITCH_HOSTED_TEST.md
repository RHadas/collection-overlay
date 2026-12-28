# Twitch Hosted Test — release candidate

Keep Video - Component enabled. Do not switch to Video Overlay. The owner confirmed the live Local Test viewer, tab-scoped fuzzy search, OAuth, and configuration data (14 games, 12 movies). The component iframe's location is determined by Twitch.

## Permissions and paths
- Config Path: config.html
- Video - Component Viewer Path: index.html
- Allowlist for Image Domains: https://cdn.cloudflare.steamstatic.com, https://media.rawg.io, https://image.tmdb.org (observed provider hosts/Steam fallback on the owner collection).
- Allowlist for URL Fetching Domains: https://collection-overlay.vercel.app (Hosted Test client normally uses Production API). For Local Test the testing base origin may be used. Do not add broad wildcard hosts.
- The arbitrary per-item cover URL feature is constrained by Twitch's permitted image hosts; unsupported images show a label. If a provider redirects to another CDN, diagnose that exact destination and add it if appropriate.

Generate the ZIP with `python3 scripts/package-extension.py /path/streamer-collection-hosted-test.zip`. Only index.html, config.html, viewer.js, config.js are included. No server code, keys, or env files. The Hosted Test client defaults to the Production API, so validate Production configuration first. Upload in the existing extension version's Files tab, then move to Hosted Test, with approved test accounts. Do not submit to Review or Release until real hosted playback and configuration pass.

## Release blockers
- Verify image and second-streamer/mobile behavior in Twitch as applicable. Mobile support is not confirmed or declared enabled.
- Production environment variables must be present in Vercel; Preview configuration is not sufficient. Register production callback `https://collection-overlay.vercel.app/api/auth-callback` in the same Twitch OAuth application's allowed URLs without removing the Preview callback.
- Explicit approval required before changing Production / merging main. Redeploy after config as part of the one release merge.
- Temporary Preview protection exception on collection-overlay-4jfnp4bwa-mrnovgorodov-2382.vercel.app must be revoked when Local Test no longer requires it.
