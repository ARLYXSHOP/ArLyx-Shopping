-- ARLYX SHOPPING community reviews and moderation
-- Run once in the Supabase SQL Editor.

create table if not exists public.product_reviews (
  id uuid primary key default gen_random_uuid(),
  product_id text not null check (char_length(product_id) between 1 and 180),
  reviewer_id uuid not null,
  reviewer_name text not null default 'Shopper' check (char_length(reviewer_name) between 1 and 40),
  rating smallint not null check (rating between 1 and 5),
  title text not null check (char_length(title) between 3 and 80),
  body text not null check (char_length(body) between 10 and 1200),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  unique (product_id, reviewer_id)
);

-- Existing reviews from the pre-moderation schema stay approved exactly once.
-- Newly created tables default to pending; rerunning this script never approves pending submissions.
do $
begin
  if not exists (
    select 1 from information_schema.columns
    where table_schema='public' and table_name='product_reviews' and column_name='status'
  ) then
    alter table public.product_reviews
      add column status text not null default 'approved';
  end if;
end $;

alter table public.product_reviews
  drop constraint if exists product_reviews_status_check;
alter table public.product_reviews
  add constraint product_reviews_status_check
  check (status in ('pending','approved','rejected'));

create index if not exists product_reviews_product_status_created_idx
  on public.product_reviews (product_id, status, created_at desc);

alter table public.product_reviews enable row level security;

drop policy if exists "Anyone can read product reviews" on public.product_reviews;
drop policy if exists "Visitors can read approved product reviews" on public.product_reviews;
create policy "Visitors can read approved product reviews"
  on public.product_reviews for select
  to anon, authenticated
  using (status = 'approved');

drop policy if exists "Visitors can submit product reviews" on public.product_reviews;
create policy "Visitors can submit product reviews"
  on public.product_reviews for insert
  to anon, authenticated
  with check (
    status = 'pending'
    and char_length(product_id) between 1 and 180
    and char_length(reviewer_name) between 1 and 40
    and rating between 1 and 5
    and char_length(title) between 3 and 80
    and char_length(body) between 10 and 1200
  );

grant select, insert on public.product_reviews to anon, authenticated;

create table if not exists public.product_review_reports (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null references public.product_reviews(id) on delete cascade,
  reporter_id uuid not null,
  reason text not null check (reason in ('spam','offensive','irrelevant','fake','other')),
  details text not null default '' check (char_length(details) <= 500),
  created_at timestamptz not null default now(),
  unique (review_id, reporter_id)
);

create index if not exists product_review_reports_review_created_idx
  on public.product_review_reports (review_id, created_at desc);

alter table public.product_review_reports enable row level security;
revoke all on public.product_review_reports from anon, authenticated, public;

drop policy if exists "Visitors can report product reviews" on public.product_review_reports;
create policy "Visitors can report product reviews"
  on public.product_review_reports for insert
  to anon, authenticated
  with check (
    char_length(details) <= 500
    and reason in ('spam','offensive','irrelevant','fake','other')
  );

grant insert on public.product_review_reports to anon, authenticated;

-- Moderation is performed by an authorized administrator in Supabase Table Editor:
-- product_reviews.status = approved or rejected.
-- Reports are private to administrators (no public SELECT policy).


-- Private administrator allowlist. No public registration or self-promotion.
create table if not exists public.review_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.review_admins enable row level security;
revoke all on public.review_admins from anon, authenticated, public;
grant select on public.review_admins to authenticated;
drop policy if exists "Review admins can read their own grant" on public.review_admins;
create policy "Review admins can read their own grant"
  on public.review_admins for select
  to authenticated
  using (user_id = (select auth.uid()));

-- Approved reviews remain public; authenticated administrators can also see all moderation states.
drop policy if exists "Visitors can read approved product reviews" on public.product_reviews;
create policy "Visitors and review admins can read reviews"
  on public.product_reviews for select
  to anon, authenticated
  using (
    status = 'approved'
    or exists (
      select 1 from public.review_admins a
      where a.user_id = (select auth.uid())
    )
  );

drop policy if exists "Review admins can moderate reviews" on public.product_reviews;
create policy "Review admins can moderate reviews"
  on public.product_reviews for update
  to authenticated
  using (exists (select 1 from public.review_admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.review_admins a where a.user_id = (select auth.uid())));

drop policy if exists "Review admins can delete reviews" on public.product_reviews;
create policy "Review admins can delete reviews"
  on public.product_reviews for delete
  to authenticated
  using (exists (select 1 from public.review_admins a where a.user_id = (select auth.uid())));

grant update (status) on public.product_reviews to authenticated;
grant delete on public.product_reviews to authenticated;

drop policy if exists "Review admins can read reports" on public.product_review_reports;
create policy "Review admins can read reports"
  on public.product_review_reports for select
  to authenticated
  using (exists (select 1 from public.review_admins a where a.user_id = (select auth.uid())));

drop policy if exists "Review admins can delete reports" on public.product_review_reports;
create policy "Review admins can delete reports"
  on public.product_review_reports for delete
  to authenticated
  using (exists (select 1 from public.review_admins a where a.user_id = (select auth.uid())));

grant select, delete on public.product_review_reports to authenticated;
