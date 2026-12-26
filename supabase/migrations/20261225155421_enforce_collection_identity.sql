-- Enforce per-streamer identity at the database layer so concurrent requests
-- cannot create duplicate pending applications or duplicate collection entries.
create unique index if not exists connection_applications_one_pending_per_streamer
  on public.connection_applications (twitch_user_id)
  where status = 'pending';

create unique index if not exists collection_items_catalog_identity_unique
  on public.collection_items (twitch_user_id, item_type, external_source, external_id)
  where external_id is not null;

create unique index if not exists collection_items_manual_title_unique
  on public.collection_items (twitch_user_id, item_type, lower(title))
  where external_id is null;
