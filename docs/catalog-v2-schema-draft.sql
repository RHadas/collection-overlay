-- DRAFT ONLY. Do not execute on the R9 moderation database.
-- Review in an isolated test database and generate a tracked Supabase migration
-- once the CLI is available. If preflight finds collisions, resolve manually.
-- Extend the current confirmed source constraint; leave existing RLS/RPC intact.
begin;
alter table public.collection_items drop constraint collection_items_external_source_check;
alter table public.collection_items add constraint collection_items_external_source_check
 check ((item_type='game' and external_source in ('rawg','igdb','steam','manual'))
     or (item_type='movie' and external_source in ('tmdb','omdb','wikidata','manual')));
-- Unique identity for linked provider IDs, including legacy primary IDs.
-- Index creation deliberately fails if pre-existing data is inconsistent.
create unique index collection_items_link_rawg on public.collection_items
(twitch_user_id,item_type,(case when external_source='rawg' then external_id else metadata->'catalog_ids'->>'rawg' end));
create unique index collection_items_link_igdb on public.collection_items
(twitch_user_id,item_type,(case when external_source='igdb' then external_id else metadata->'catalog_ids'->>'igdb' end));
create unique index collection_items_link_steam on public.collection_items
(twitch_user_id,item_type,(case when external_source='steam' then external_id else metadata->'catalog_ids'->>'steam' end));
create unique index collection_items_link_tmdb on public.collection_items
(twitch_user_id,item_type,(case when external_source='tmdb' then external_id else metadata->'catalog_ids'->>'tmdb' end));
create unique index collection_items_link_omdb on public.collection_items
(twitch_user_id,item_type,(case when external_source='omdb' then external_id else metadata->'catalog_ids'->>'omdb' end));
create unique index collection_items_link_wikidata on public.collection_items
(twitch_user_id,item_type,(case when external_source='wikidata' then external_id else metadata->'catalog_ids'->>'wikidata' end));
commit;
