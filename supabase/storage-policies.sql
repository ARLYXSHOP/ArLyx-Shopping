-- ARLYX SHOPPING Storage setup. Safe to rerun.
-- Product archives remain private; buyer download access must be granted only
-- after a verified paid order entitlement exists.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values
 ('marketplace-private','marketplace-private',false,104857600,array['application/zip','application/x-zip-compressed','application/octet-stream']),
 ('marketplace-assets','marketplace-assets',true,5242880,array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public=excluded.public,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists "Creators upload own private product archives" on storage.objects;
create policy "Creators upload own private product archives" on storage.objects for insert to authenticated
with check (bucket_id='marketplace-private' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Creators read own private product archives" on storage.objects;
create policy "Creators read own private product archives" on storage.objects for select to authenticated
using (bucket_id='marketplace-private' and ((storage.foldername(name))[1]=(select auth.uid())::text or (select public.is_marketplace_admin())));
drop policy if exists "Creators replace own private product archives" on storage.objects;
create policy "Creators replace own private product archives" on storage.objects for update to authenticated
using (bucket_id='marketplace-private' and (storage.foldername(name))[1]=(select auth.uid())::text)
with check (bucket_id='marketplace-private' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Creators delete own private product archives" on storage.objects;
create policy "Creators delete own private product archives" on storage.objects for delete to authenticated
using (bucket_id='marketplace-private' and ((storage.foldername(name))[1]=(select auth.uid())::text or (select public.is_marketplace_admin())));

drop policy if exists "Public can view marketplace product images" on storage.objects;
create policy "Public can view marketplace product images" on storage.objects for select to anon,authenticated
using (bucket_id='marketplace-assets');
drop policy if exists "Creators upload own marketplace product images" on storage.objects;
create policy "Creators upload own marketplace product images" on storage.objects for insert to authenticated
with check (bucket_id='marketplace-assets' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Creators update own marketplace product images" on storage.objects;
create policy "Creators update own marketplace product images" on storage.objects for update to authenticated
using (bucket_id='marketplace-assets' and (storage.foldername(name))[1]=(select auth.uid())::text)
with check (bucket_id='marketplace-assets' and (storage.foldername(name))[1]=(select auth.uid())::text);
drop policy if exists "Creators delete own marketplace product images" on storage.objects;
create policy "Creators delete own marketplace product images" on storage.objects for delete to authenticated
using (bucket_id='marketplace-assets' and ((storage.foldername(name))[1]=(select auth.uid())::text or (select public.is_marketplace_admin())));

-- Trigger functions are invoked by PostgreSQL triggers, not by client RPC.
revoke all on function public.guard_marketplace_sensitive_fields() from public,anon,authenticated;
-- Admin lookup is required by authenticated RLS policies, never by anonymous visitors.
revoke all on function public.is_marketplace_admin() from public,anon;
grant execute on function public.is_marketplace_admin() to authenticated;
