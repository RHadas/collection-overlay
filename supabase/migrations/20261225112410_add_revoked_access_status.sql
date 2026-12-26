alter table public.streamers drop constraint if exists streamers_access_status_check;
alter table public.streamers add constraint streamers_access_status_check
  check (access_status in ('pending','approved','rejected','suspended','revoked'));

alter table public.connection_applications drop constraint if exists connection_applications_status_check;
alter table public.connection_applications add constraint connection_applications_status_check
  check (status in ('pending','approved','rejected','suspended','revoked'));
