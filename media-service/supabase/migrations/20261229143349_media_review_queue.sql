alter table public.sc_media_posts add column review_after timestamptz;
create index sc_media_posts_review_due on public.sc_media_posts(review_after) where status='draft' and release_only=false and review_after is not null;
