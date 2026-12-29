# Streamer Collection (SC) — Twitch review submission

**Owner preflight — do not paste into the review form:** Before submitting, verify that qa_moderation and qa_moderation3 show Active in the owner dashboard after the verified Twitch reviewer provisioning action. Upload the R7 ZIP and complete Hosted Test, including a real moderator grant/edit/revoke scenario. Confirm privacy/contact details, live activation on arcannof and applicable licensing. The review channel field is `arcannof` (not a full URL).

## Walkthrough Guide and Change Log (paste only this section after preflight)

### Change Log
- Browse the broadcaster's completed games and watched films, with category-specific search, cover art, optional ratings and attributed comments.
- Broadcasters manage their own collections in Creator Console, including catalog suggestions, file import, editing and deletion.
- Broadcasters can grant and revoke collection-editing access to verified Twitch moderators.

### Review instructions
1. Install Streamer Collection on your Twitch test channel as a video component and open the extension's configuration page. The channel is detected automatically and there are no settings to save.
2. Select “Открыть Creator Console” (Open Creator Console), then “Войти как стример” (Sign in as broadcaster) and authorize with your own Twitch account. The official review channels qa_moderation and qa_moderation3 have been approved for access to their own collections. Other broadcasters require manual approval; no separate password or API key is needed.
3. In Creator Console, select “Игры” (Games) or “Фильмы” (Movies), enter a title fragment in the catalog search, select “Добавить” (Add) to save the selected record directly. To assign a personal rating or comment, open the record using “Изм.” (Edit), fill in the optional fields and select “Сохранить запись” (Save record). You can also delete the record.
4. Activate the extension on the test channel, open the stream viewer and select the SC video component. Select Games or Movies, search within the selected category and open a record for details. Browsing does not require the viewer to share their Twitch identity.
5. For delegated editing, an actual moderator of the test channel signs in at the same Creator Console using “Войти как модератор” (Sign in as moderator) and consents to the read-only list of moderated channels. The broadcaster grants that Twitch login in the channel Moderators section. The moderator chooses the granted channel. Removing the grant or Twitch moderator role removes collection-editing access.

The extension provides read-only browsing for viewers; viewers cannot submit content. Published personal comments identify the authenticated author, and the broadcaster can remove records or clear comments.

Support: streamercollection.app@proton.me
Privacy: https://collection-overlay.vercel.app/privacy.html
