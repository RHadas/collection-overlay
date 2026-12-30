-- Optional review only. Never apply to the live Media Center without approval.
-- Compatible with both newest-first paginated and oldest-first legacy reads.
create index sc_media_posts_queue_order on public.sc_media_posts(created_at desc,id desc);
