-- ARLYX client requests and creator proposals.
-- Contacts are available only to authenticated ARLYX users while a request is open.
-- Proposal acceptance, payments and project creation remain server-controlled.
create table if not exists public.arlyx_client_requests (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 5 and 120),
  description text not null check (char_length(btrim(description)) between 20 and 5000),
  category text not null check (char_length(btrim(category)) between 2 and 80),
  platform text not null default 'Peu importe' check (char_length(platform) between 2 and 60),
  budget_min_usd numeric(12,2) check (budget_min_usd is null or budget_min_usd >= 0),
  budget_max_usd numeric(12,2) check (budget_max_usd is null or budget_max_usd >= 0),
  deadline text not null default 'À discuter' check (char_length(deadline) between 2 and 80),
  status text not null default 'open' check (status in ('open','paused','in_discussion','awarded','closed','cancelled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (budget_min_usd is null or budget_max_usd is null or budget_min_usd <= budget_max_usd)
);
create index if not exists arlyx_client_requests_browse_idx
  on public.arlyx_client_requests(status, created_at desc);
create index if not exists arlyx_client_requests_owner_idx
  on public.arlyx_client_requests(client_id, updated_at desc);

create table if not exists public.arlyx_request_contacts (
  request_id uuid primary key references public.arlyx_client_requests(id) on delete cascade,
  email text,
  phone text,
  whatsapp text,
  telegram text,
  website text,
  other_contact text,
  updated_at timestamptz not null default now(),
  check (coalesce(email,phone,whatsapp,telegram,website,other_contact) is not null)
);

create table if not exists public.arlyx_request_proposals (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.arlyx_client_requests(id) on delete cascade,
  creator_id uuid not null references auth.users(id) on delete cascade,
  message text not null check (char_length(btrim(message)) between 20 and 4000),
  proposed_price_usd numeric(12,2) not null check (proposed_price_usd >= 0),
  estimated_days integer check (estimated_days is null or estimated_days between 1 and 3650),
  status text not null default 'pending' check (status in ('pending','shortlisted','accepted','declined','withdrawn')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(request_id, creator_id)
);
create index if not exists arlyx_request_proposals_creator_idx
  on public.arlyx_request_proposals(creator_id, created_at desc);
create index if not exists arlyx_request_proposals_request_idx
  on public.arlyx_request_proposals(request_id, created_at desc);

alter table public.arlyx_client_requests enable row level security;
alter table public.arlyx_request_contacts enable row level security;
alter table public.arlyx_request_proposals enable row level security;

drop policy if exists "ARLYX users browse open requests" on public.arlyx_client_requests;
create policy "ARLYX users browse open requests"
on public.arlyx_client_requests for select to authenticated
using (status = 'open' or client_id = (select auth.uid()));

drop policy if exists "ARLYX clients create own requests" on public.arlyx_client_requests;
create policy "ARLYX clients create own requests"
on public.arlyx_client_requests for insert to authenticated
with check (client_id = (select auth.uid()));

drop policy if exists "ARLYX clients update own requests" on public.arlyx_client_requests;
create policy "ARLYX clients update own requests"
on public.arlyx_client_requests for update to authenticated
using (client_id = (select auth.uid()))
with check (client_id = (select auth.uid()));

drop policy if exists "ARLYX users view contacts for open requests" on public.arlyx_request_contacts;
create policy "ARLYX users view contacts for open requests"
on public.arlyx_request_contacts for select to authenticated
using (exists (
  select 1 from public.arlyx_client_requests r
  where r.id = request_id and (r.status = 'open' or r.client_id = (select auth.uid()))
));

drop policy if exists "ARLYX clients add own request contacts" on public.arlyx_request_contacts;
create policy "ARLYX clients add own request contacts"
on public.arlyx_request_contacts for insert to authenticated
with check (exists (
  select 1 from public.arlyx_client_requests r
  where r.id = request_id and r.client_id = (select auth.uid())
));

drop policy if exists "ARLYX clients update own request contacts" on public.arlyx_request_contacts;
create policy "ARLYX clients update own request contacts"
on public.arlyx_request_contacts for update to authenticated
using (exists (
  select 1 from public.arlyx_client_requests r
  where r.id = request_id and r.client_id = (select auth.uid())
))
with check (exists (
  select 1 from public.arlyx_client_requests r
  where r.id = request_id and r.client_id = (select auth.uid())
));

drop policy if exists "ARLYX users view relevant proposals" on public.arlyx_request_proposals;
create policy "ARLYX users view relevant proposals"
on public.arlyx_request_proposals for select to authenticated
using (
  creator_id = (select auth.uid())
  or exists (
    select 1 from public.arlyx_client_requests r
    where r.id = request_id and r.client_id = (select auth.uid())
  )
);

drop policy if exists "ARLYX creators propose on open requests" on public.arlyx_request_proposals;
create policy "ARLYX creators propose on open requests"
on public.arlyx_request_proposals for insert to authenticated
with check (
  creator_id = (select auth.uid())
  and exists (
    select 1 from public.arlyx_client_requests r
    where r.id = request_id and r.status = 'open' and r.client_id <> (select auth.uid())
  )
);

-- No client-side UPDATE/DELETE on proposals: moderation and decisions will use
-- authenticated server endpoints so proposal history cannot be silently altered.
revoke update, delete on public.arlyx_request_proposals from anon, authenticated;
grant select, insert on public.arlyx_request_proposals to authenticated;
revoke update on public.arlyx_client_requests from anon, authenticated;
grant select, insert on public.arlyx_client_requests to authenticated;
grant update (title, description, category, platform, budget_min_usd, budget_max_usd, deadline, updated_at) on public.arlyx_client_requests to authenticated;
grant select, insert, update on public.arlyx_request_contacts to authenticated;
