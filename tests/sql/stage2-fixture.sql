-- Synthetic baseline for disposable PostgreSQL only. No Supabase connection,
-- users, real collection records or credentials are required.
\set ON_ERROR_STOP on
DO $$ BEGIN IF current_database() <> 'sc_catalog_fixture' THEN RAISE EXCEPTION 'FIXTURE_DATABASE_REQUIRED'; END IF; END $$;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA private;
GRANT USAGE ON SCHEMA public, private TO service_role;
CREATE TABLE public.streamers(twitch_user_id text PRIMARY KEY,access_status text NOT NULL,
 account_role text NOT NULL DEFAULT 'streamer',twitch_login text,display_name text,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.connection_applications(twitch_user_id text PRIMARY KEY,status text NOT NULL,submitted_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE public.connection_applications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.connection_applications FROM public,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.connection_applications TO service_role;
CREATE TABLE public.collection_items(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),twitch_user_id text NOT NULL REFERENCES public.streamers,
 item_type text NOT NULL CHECK(item_type IN ('game','movie')),title text NOT NULL,
 external_source text NOT NULL DEFAULT 'manual',external_id text,cover_url text,metadata jsonb DEFAULT '{}'::jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT collection_items_external_source_check CHECK(external_source IN ('rawg','tmdb','manual')));
ALTER TABLE public.streamers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collection_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.streamers,public.collection_items FROM public,anon,authenticated;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.streamers,public.collection_items TO service_role;
CREATE POLICY streamers_service_only ON public.streamers FOR ALL TO service_role USING(true) WITH CHECK(true);
CREATE POLICY collection_service_only ON public.collection_items FOR ALL TO service_role USING(true) WITH CHECK(true);
CREATE UNIQUE INDEX fixture_primary_catalog_identity ON public.collection_items(twitch_user_id,item_type,external_source,external_id) WHERE external_id IS NOT NULL;
CREATE INDEX fixture_collection_scope ON public.collection_items(twitch_user_id,item_type);
INSERT INTO public.streamers(twitch_user_id,access_status,account_role,twitch_login,display_name) VALUES
 ('900000001','approved','owner','fixture_owner','Fixture Owner'),
 ('900000002','approved','streamer','fixture_streamer','Fixture Streamer'),
 ('900000003','pending','streamer','fixture_pending','Fixture Pending');
