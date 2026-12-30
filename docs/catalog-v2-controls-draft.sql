-- REVIEW ONLY. Never apply to the production database before approval.
begin;
create table if not exists public.sc_catalog_controls (
 id integer primary key check (id=1),
 enabled jsonb not null default '{"catalog_v2":false,"igdb":false,"steam":false,"omdb":false,"wikidata":false}'::jsonb,
 revision integer not null default 0 check (revision>=0),
 updated_at timestamptz not null default now(),
 updated_by text check (updated_by is null or updated_by ~ '^[0-9]{1,32}$'),
 check (jsonb_typeof(enabled)='object'
   and enabled - array['catalog_v2','igdb','steam','omdb','wikidata'] = '{}'::jsonb
   and jsonb_typeof(enabled->'catalog_v2') is not distinct from 'boolean'
   and jsonb_typeof(enabled->'igdb') is not distinct from 'boolean'
   and jsonb_typeof(enabled->'steam') is not distinct from 'boolean'
   and jsonb_typeof(enabled->'omdb') is not distinct from 'boolean'
   and jsonb_typeof(enabled->'wikidata') is not distinct from 'boolean')
);
alter table public.sc_catalog_controls enable row level security;
revoke all on public.sc_catalog_controls from public, anon, authenticated;
grant select, update on public.sc_catalog_controls to service_role;
create policy sc_catalog_controls_service_only on public.sc_catalog_controls for all to service_role using (true) with check (true);
insert into public.sc_catalog_controls(id) values(1) on conflict do nothing;
commit;
