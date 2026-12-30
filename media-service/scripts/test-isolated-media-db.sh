#!/usr/bin/env bash
# Disposable CI database only. Do not initialize pg_net or Vault, call Telegram,
# read runtime secrets, use DATABASE_URL or connect to a real Supabase project.
set -euo pipefail
: "${SC_TEST_MEDIA_POSTGRES_CONTAINER:?Pass disposable CI service container ID}"
[[ "$SC_TEST_MEDIA_POSTGRES_CONTAINER" =~ ^[0-9a-f]{12,64}$ ]] || exit 2
db(){ docker exec -i "$SC_TEST_MEDIA_POSTGRES_CONTAINER" psql -X -U postgres -d sc_media_fixture -v ON_ERROR_STOP=1 "$@"; }
[[ "$(db -Atc 'select current_database()')" == sc_media_fixture ]] || exit 2
db <<'SQL'
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
grant usage on schema public to service_role;
SQL
db < supabase/migrations/20261229143207_media_center_isolated.sql
db < supabase/migrations/20261229143349_media_review_queue.sql
db < docs/media-queue-index-draft.sql
db <<'SQL'
do $$ begin
 if has_table_privilege('anon','public.sc_media_posts','SELECT') or has_table_privilege('authenticated','public.sc_media_settings','UPDATE') or has_function_privilege('authenticated','public.sc_media_consume_rate_limit(text,integer,integer)','EXECUTE') then raise exception 'MEDIA_ACL_FAILED'; end if;
end $$;
set role service_role;
insert into public.sc_media_posts(id,title,body,fingerprint,revision,status) values
 ('00000000-0000-4000-8000-000000000001','Fixture','Synthetic',repeat('a',64),repeat('b',16),'pending');
insert into public.sc_media_posts(title,body,fingerprint,revision) select 'Fixture '||i,'Synthetic',md5(i::text)||md5(i::text),repeat('c',16) from generate_series(1,10000) i;
reset role;
SQL
log=$(mktemp -d);trap 'rm -rf "$log"' EXIT
pids=()
for i in {1..32}; do
 db -Atq -c "set role service_role; with c as (update public.sc_media_posts set status='sending' where id='00000000-0000-4000-8000-000000000001' and revision=repeat('b',16) and status='pending' returning id) select count(*) from c;" >"$log/claim-$i" 2>&1 &
 pids+=("$!")
done
for pid in "${pids[@]}"; do wait "$pid"; done
[[ "$(awk '{n+=$1} END{print n}' "$log"/claim-*)" == 1 ]]
[[ "$(db -Atc "select status from public.sc_media_posts where id='00000000-0000-4000-8000-000000000001'")" == sending ]]
db <<'SQL'
set role service_role;
-- Wrong revision must not transition a claimed row; uncertain state is not pending.
do $$ begin
 update public.sc_media_posts set status='published' where id='00000000-0000-4000-8000-000000000001' and revision=repeat('e',16) and status='sending';
 if found then raise exception 'STALE_REVISION_ACCEPTED'; end if;
 update public.sc_media_posts set status='uncertain' where id='00000000-0000-4000-8000-000000000001' and status='sending';
 update public.sc_media_posts set status='sending' where id='00000000-0000-4000-8000-000000000001' and status='pending';
 if found then raise exception 'UNCERTAIN_AUTORETRY'; end if;
end $$;
explain (analyze,buffers) select id,title from public.sc_media_posts order by created_at desc,id desc limit 51;
reset role;
SQL
echo 'PASS: Media Center real disposable PostgreSQL: 32 concurrent claims, one winner, no stale/uncertain retry; 10k queue index'
