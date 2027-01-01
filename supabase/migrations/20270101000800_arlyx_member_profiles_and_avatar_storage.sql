-- ARLYX member profiles and public avatar storage
create table if not exists public.arlyx_member_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text unique,
  first_name text not null default '',
  last_name text not null default '',
  display_name text not null default '',
  birth_date date,
  country text not null default '',
  bio text not null default '',
  avatar_path text not null default '',
  account_role text not null default 'client' check (account_role in ('client','creator')),
  public_profile boolean not null default true,
  contact_public boolean not null default false,
  public_email text not null default '',
  whatsapp text not null default '',
  telegram text not null default '',
  website text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint arlyx_member_username_format check (username is null or username ~ '^[A-Za-z0-9_.-]{3,30}$')
);
alter table public.arlyx_member_profiles enable row level security;
drop policy if exists "Members read own profile" on public.arlyx_member_profiles;
create policy "Members read own profile" on public.arlyx_member_profiles for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Members read public profiles" on public.arlyx_member_profiles;
create policy "Members read public profiles" on public.arlyx_member_profiles for select to authenticated using (public_profile = true);
drop policy if exists "Members create own profile" on public.arlyx_member_profiles;
create policy "Members create own profile" on public.arlyx_member_profiles for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "Members update own profile" on public.arlyx_member_profiles;
create policy "Members update own profile" on public.arlyx_member_profiles for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
grant select, insert, update on public.arlyx_member_profiles to authenticated;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('arlyx-avatars','arlyx-avatars',true,5242880,array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public=true,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "Users upload own ARLYX avatar" on storage.objects;
create policy "Users upload own ARLYX avatar" on storage.objects for insert to authenticated with check (bucket_id='arlyx-avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Users update own ARLYX avatar" on storage.objects;
create policy "Users update own ARLYX avatar" on storage.objects for update to authenticated using (bucket_id='arlyx-avatars' and (storage.foldername(name))[1]=(select auth.uid())::text) with check (bucket_id='arlyx-avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Users delete own ARLYX avatar" on storage.objects;
create policy "Users delete own ARLYX avatar" on storage.objects for delete to authenticated using (bucket_id='arlyx-avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Public read ARLYX avatars" on storage.objects;
create policy "Public read ARLYX avatars" on storage.objects for select to anon,authenticated using (bucket_id='arlyx-avatars');