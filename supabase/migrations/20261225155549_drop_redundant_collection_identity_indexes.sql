-- The catalog identity and title indexes already existed in the schema.
-- Remove only the duplicate copies introduced by the previous migration.
drop index if exists public.collection_items_catalog_identity_unique;
drop index if exists public.collection_items_manual_title_unique;
