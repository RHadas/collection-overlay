create policy api_rate_limits_service_role_only
on private.api_rate_limits
for all to service_role
using (true)
with check (true);

create policy streamers_service_role_only
on public.streamers
for all to service_role
using (true)
with check (true);

create policy connection_applications_service_role_only
on public.connection_applications
for all to service_role
using (true)
with check (true);

create policy collection_items_service_role_only
on public.collection_items
for all to service_role
using (true)
with check (true);
