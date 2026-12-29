# Twitch submission draft — Streamer Collection

**DRAFT. Do not submit until the R6 asset upload, Hosted Test checks, licensing/attribution, support details and reviewer enrollment path have been verified.**

Review channel: `arcannof` (owner must activate latest extension version there).

## Changelog — release candidate

- Browse the broadcaster's completed games and watched films, search within the selected category, and see optional personal ratings and attributed comments.
- Broadcasters manage isolated channel collections in Creator Console with catalog suggestions, import, editing and deletion.
- Broadcasters can grant and revoke collection editing access for verified Twitch moderators. Viewers do not need to sign in or install separate software to browse.

## First-use walkthrough (draft)

1. Install Streamer Collection on your test channel as a video component and open its broadcaster configuration page.
2. Follow the Creator Console link and sign in with your own Twitch account. The service currently uses channel approval; the two official Twitch review channels (qa_moderation and qa_moderation3) must first be provisioned by the owner using their verified Helix IDs; other channel requests remain subject to normal approval. The owner must verify both show Active before submission. No developer credentials are shared. After approval, reload the console.
3. Choose Games or Films, enter part of a title, then select Add from the catalog results. Save an optional personal rating/comment (the comment includes its authenticated author). File import is optional.
4. In Twitch, activate the extension component, open the stream viewer, and open the SC component. Search or switch categories and open a record to see details.
5. For delegated editing, an actual Twitch moderator logs in via the moderator entry and consents to the read-only moderated-channels scope; the broadcaster grants that Twitch login. The moderator chooses the granted channel; revocation removes access.

Viewer collections are public read-only. User credentials and API keys stay server-side; no account passwords are needed. Public reviews are removable from the broadcaster console.

Privacy: https://collection-overlay.vercel.app/privacy.html
Creator: https://collection-overlay.vercel.app/creator.html
Support email: streamercollection.app@proton.me.
Author email: streamercollection.app@proton.me.
No Bits, commerce, advertising, viewer uploads or auction mechanics in the release candidate.
