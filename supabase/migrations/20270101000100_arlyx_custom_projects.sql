-- ARLYX custom projects: secure data foundation
-- This migration creates collaboration records only. It does NOT accept, hold,
-- release, or refund money. Payment state must be written by trusted server code
-- after verification of an authorized provider webhook.

create extension if not exists pgcrypto;

create table if not exists public.arlyx_projects (
  id uuid primary key default gen_random_uuid(),
  request_id text,
  client_id uuid not null references auth.users(id),
  creator_id uuid not null references auth.users(id),
  title text not null check (length(title) between 3 and 160),
  description text not null default '',
  -- Agreed gross project amount, before the ARLYX 10% platform fee.
  price_usd numeric(12,2) not null check (price_usd >= 0),
  currency text not null default 'USD' check (currency = 'USD'),
  platform_fee_rate numeric(5,4) not null default 0.10 check (platform_fee_rate = 0.10),
  transfer_fee_usd numeric(12,2),
  status text not null default 'proposal'
    check (status in ('proposal','awaiting_funding','funded','in_progress','delivered','revision_requested','approved','rejected','disputed','cancelled','refunded')),
  funding_status text not null default 'unfunded'
    check (funding_status in ('unfunded','pending','confirmed','held','released','refund_pending','refunded','failed')),
  funded_at timestamptz,
  delivered_at timestamptz,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (client_id <> creator_id)
);

create index if not exists arlyx_projects_client_idx on public.arlyx_projects(client_id, updated_at desc);
create index if not exists arlyx_projects_creator_idx on public.arlyx_projects(creator_id, updated_at desc);

create table if not exists public.arlyx_project_messages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.arlyx_projects(id) on delete cascade,
  sender_id uuid not null references auth.users(id),
  body text not null check (length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);
create index if not exists arlyx_project_messages_project_idx on public.arlyx_project_messages(project_id, created_at);

create table if not exists public.arlyx_project_files (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.arlyx_projects(id) on delete cascade,
  uploader_id uuid not null references auth.users(id),
  storage_path text not null unique,
  original_name text not null,
  mime_type text,
  size_bytes bigint not null check (size_bytes > 0),
  version_label text not null default 'v1',
  note text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists arlyx_project_files_project_idx on public.arlyx_project_files(project_id, created_at);

create table if not exists public.arlyx_project_reviews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.arlyx_projects(id) on delete cascade,
  client_id uuid not null references auth.users(id),
  decision text not null check (decision in ('approved','revision_requested','rejected','disputed')),
  reason text not null default '',
  created_at timestamptz not null default now()
);
create unique index if not exists arlyx_one_approval_per_project
  on public.arlyx_project_reviews(project_id) where decision = 'approved';

create table if not exists public.arlyx_creator_reputation_events (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.arlyx_projects(id) on delete cascade,
  creator_id uuid not null references auth.users(id),
  event_type text not null check (event_type in ('approved','disapproved','recommended')),
  reviewer_id uuid references auth.users(id),
  created_at timestamptz not null default now(),
  unique(project_id, event_type)
);
create index if not exists arlyx_reputation_creator_idx
  on public.arlyx_creator_reputation_events(creator_id, event_type);

alter table public.arlyx_projects enable row level security;
alter table public.arlyx_project_messages enable row level security;
alter table public.arlyx_project_files enable row level security;
alter table public.arlyx_project_reviews enable row level security;
alter table public.arlyx_creator_reputation_events enable row level security;

-- Projects: participants can read only. Creation and status/funding changes
-- are intentionally server-only until validated Edge Functions exist.
drop policy if exists "project participants read projects" on public.arlyx_projects;
create policy "project participants read projects" on public.arlyx_projects
  for select to authenticated using (auth.uid() = client_id or auth.uid() = creator_id);

drop policy if exists "project participants read messages" on public.arlyx_project_messages;
create policy "project participants read messages" on public.arlyx_project_messages
  for select to authenticated using (
    exists (select 1 from public.arlyx_projects p
      where p.id = project_id and auth.uid() in (p.client_id, p.creator_id))
  );
drop policy if exists "participants send messages" on public.arlyx_project_messages;
create policy "participants send messages" on public.arlyx_project_messages
  for insert to authenticated with check (
    sender_id = auth.uid() and exists (
      select 1 from public.arlyx_projects p
      where p.id = project_id and auth.uid() in (p.client_id, p.creator_id)
    )
  );

drop policy if exists "participants read project files" on public.arlyx_project_files;
create policy "participants read project files" on public.arlyx_project_files
  for select to authenticated using (
    exists (select 1 from public.arlyx_projects p
      where p.id = project_id and auth.uid() in (p.client_id, p.creator_id))
  );
drop policy if exists "funded creator uploads files" on public.arlyx_project_files;
create policy "funded creator uploads files" on public.arlyx_project_files
  for insert to authenticated with check (
    uploader_id = auth.uid() and exists (
      select 1 from public.arlyx_projects p
      where p.id = project_id and p.creator_id = auth.uid()
        and p.funding_status in ('confirmed','held')
    )
  );

-- Reviews are read-only to clients. Decisions must pass through a server
-- function that checks project state, records the decision, and updates status.
drop policy if exists "participants read project reviews" on public.arlyx_project_reviews;
create policy "participants read project reviews" on public.arlyx_project_reviews
  for select to authenticated using (
    exists (select 1 from public.arlyx_projects p
      where p.id = project_id and auth.uid() in (p.client_id, p.creator_id))
  );

-- Reputation is public-readable, but has no client insert/update/delete policy.
-- Only a trusted server function may append verified events.
drop policy if exists "public reputation read" on public.arlyx_creator_reputation_events;
create policy "public reputation read" on public.arlyx_creator_reputation_events
  for select to anon, authenticated using (true);

-- Private project file bucket. Files are stored under:
-- <project_uuid>/<random_filename>. Participants may read; only the funded
-- project creator may upload. No public access and no client deletion.
insert into storage.buckets (id, name, public, file_size_limit)
values ('arlyx-project-files', 'arlyx-project-files', false, 52428800)
on conflict (id) do update set public = false, file_size_limit = 52428800;

drop policy if exists "ARLYX project participants read files" on storage.objects;
create policy "ARLYX project participants read files" on storage.objects
  for select to authenticated using (
    bucket_id = 'arlyx-project-files'
    and exists (
      select 1 from public.arlyx_projects p
      where p.id::text = (storage.foldername(name))[1]
        and auth.uid() in (p.client_id, p.creator_id)
    )
  );

drop policy if exists "ARLYX funded creators upload files" on storage.objects;
create policy "ARLYX funded creators upload files" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'arlyx-project-files'
    and exists (
      select 1 from public.arlyx_projects p
      where p.id::text = (storage.foldername(name))[1]
        and p.creator_id = auth.uid()
        and p.funding_status in ('confirmed','held')
    )
  );

-- IMPORTANT: no direct client write policies for project records, payment state,
-- review decisions, or reputation. Do not activate checkout/release/refund UI
-- until provider webhook verification and server-side settlement functions exist.
