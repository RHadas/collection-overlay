\set ON_ERROR_STOP on
DO $$ BEGIN
 IF has_table_privilege('anon','public.sc_catalog_controls','SELECT') OR has_table_privilege('authenticated','public.sc_catalog_controls','UPDATE') THEN RAISE EXCEPTION 'UNSAFE_CONTROLS_GRANT'; END IF;
 IF has_function_privilege('anon','public.moderator_collection_write(text,text,text,uuid,jsonb)','EXECUTE') OR has_function_privilege('authenticated','public.sc_catalog_v2_guard_duplicate()','EXECUTE') THEN RAISE EXCEPTION 'UNSAFE_RPC_GRANT'; END IF;
 IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.sc_catalog_controls'::regclass) THEN RAISE EXCEPTION 'MISSING_RLS'; END IF;
END $$;
SET ROLE service_role;
DO $$ DECLARE changed jsonb; BEGIN
 IF (SELECT enabled->>'catalog_v2' FROM public.sc_catalog_controls WHERE id=1) IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'FEATURES_NOT_DISABLED'; END IF;
 BEGIN UPDATE public.sc_catalog_controls SET enabled='{"catalog_v2":true}' WHERE id=1; RAISE EXCEPTION 'MISSING_FLAG_ACCEPTED'; EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO public.collection_items(twitch_user_id,item_type,title,external_source,external_id,metadata) VALUES ('900000001','game','ROUTINE','rawg','12','{"released":"2025-12-04","catalog_ids":{"steam":"606160"}}');
 BEGIN
  INSERT INTO public.collection_items(twitch_user_id,item_type,title,external_source,external_id,metadata) VALUES ('900000001','game','Routine','steam','606160','{}'); RAISE EXCEPTION 'LINKED_DUPLICATE_ACCEPTED';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN
  INSERT INTO public.collection_items(twitch_user_id,item_type,title,external_source,external_id,metadata) VALUES ('900000001','game','Routine','igdb','88','{"released":"2025-12-04"}'); RAISE EXCEPTION 'UNLINKED_DUPLICATE_ACCEPTED';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 -- Different year / conflicting provider identity / different owner are permitted.
 INSERT INTO public.collection_items(twitch_user_id,item_type,title,external_source,external_id,metadata) VALUES
 ('900000001','game','Routine','igdb','99','{"released":"1995-01-01"}'),
 ('900000002','game','Routine','steam','606160','{}'),
 ('900000001','movie','Routine','tmdb','603','{"release_date":"2025-12-04"}');
 UPDATE public.collection_items SET personal_rating=9,personal_comment='Keep review',personal_comment_author='fixture' WHERE twitch_user_id='900000001' AND external_source='rawg' AND external_id='12';
 INSERT INTO public.collection_moderators(channel_id,moderator_id,twitch_login,display_name) VALUES ('900000001','900000011','moderator','Fixture Moderator');
 changed:=public.moderator_collection_write('900000001','900000011','insert',NULL,'{"item_type":"game","title":"Moderator title","external_source":"igdb","external_id":"123","metadata":{},"personal_rating":8}');
 IF changed->>'personal_rating' IS DISTINCT FROM '8' THEN RAISE EXCEPTION 'MODERATOR_WRITE_FAILED'; END IF;
 IF public.moderator_collection_write('900000001','900000011','update',(SELECT id FROM public.collection_items WHERE twitch_user_id='900000002' LIMIT 1),'{"title":"Cross owner"}') IS NOT NULL THEN RAISE EXCEPTION 'CROSS_OWNER_WRITE'; END IF;
 DELETE FROM public.collection_moderators WHERE channel_id='900000001' AND moderator_id='900000011';
 BEGIN PERFORM public.moderator_collection_write('900000001','900000011','delete',(changed->>'id')::uuid,'{}'); RAISE EXCEPTION 'REVOKED_MODERATOR_ACCEPTED'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET ROLE;
SELECT 'PASS: RLS grants, flags, linked and unlinked identity, distinct releases, review edits, RPC scope and revocation' AS result;
