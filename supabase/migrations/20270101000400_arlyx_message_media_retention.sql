-- ARLYX media lifecycle: keep text evidence and delivery files; isolate temporary chat media.
create table if not exists public.arlyx_project_message_media (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.arlyx_projects(id) on delete cascade,
 sender_id uuid not null references auth.users(id),
 storage_path text not null unique,
 original_name text not null,
 mime_type text not null,
 size_bytes bigint not null check(size_bytes > 0),
 created_at timestamptz not null default now(),
 delete_after timestamptz,
 deleted_at timestamptz
);
create index if not exists arlyx_message_media_cleanup_idx
 on public.arlyx_project_message_media(delete_after) where deleted_at is null;
alter table public.arlyx_project_message_media enable row level security;
drop policy if exists "Project participants read message media" on public.arlyx_project_message_media;
create policy "Project participants read message media" on public.arlyx_project_message_media
 for select to authenticated using(exists(select 1 from public.arlyx_projects p
 where p.id=project_id and auth.uid() in (p.client_id,p.creator_id)));
drop policy if exists "Project participants upload message media" on public.arlyx_project_message_media;
create policy "Project participants upload message media" on public.arlyx_project_message_media
 for insert to authenticated with check(sender_id=auth.uid() and exists(select 1 from public.arlyx_projects p
 where p.id=project_id and auth.uid() in (p.client_id,p.creator_id)
 and p.status not in ('approved','rejected','cancelled','refunded')));
revoke update,delete on public.arlyx_project_message_media from anon,authenticated;
grant select,insert on public.arlyx_project_message_media to authenticated;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('arlyx-message-media','arlyx-message-media',false,20971520,
 array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime'])
on conflict(id) do update set public=false,file_size_limit=20971520,
 allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists "ARLYX participants read message media objects" on storage.objects;
create policy "ARLYX participants read message media objects" on storage.objects
 for select to authenticated using(bucket_id='arlyx-message-media' and exists(
 select 1 from public.arlyx_project_message_media m join public.arlyx_projects p on p.id=m.project_id
 where m.storage_path=name and auth.uid() in (p.client_id,p.creator_id)));
drop policy if exists "ARLYX participants upload message media objects" on storage.objects;
create policy "ARLYX participants upload message media objects" on storage.objects
 for insert to authenticated with check(bucket_id='arlyx-message-media' and exists(
 select 1 from public.arlyx_projects p where p.id::text=(storage.foldername(name))[1]
 and auth.uid() in (p.client_id,p.creator_id) and p.status not in ('approved','rejected','cancelled','refunded')));
-- Queue only temporary conversation media for deletion after final approval.
-- Text messages and official delivery files remain untouched.
create table if not exists public.arlyx_media_cleanup_queue (
 id uuid primary key default gen_random_uuid(),
 media_id uuid not null unique references public.arlyx_project_message_media(id) on delete cascade,
 storage_path text not null,
 queued_at timestamptz not null default now(),
 processed_at timestamptz,
 attempts integer not null default 0
);
alter table public.arlyx_media_cleanup_queue enable row level security;
revoke all on public.arlyx_media_cleanup_queue from anon,authenticated;
create or replace function public.arlyx_queue_approved_project_media()
returns trigger language plpgsql security definer
set search_path=public,pg_temp as $$
begin
 if new.status='approved' and old.status is distinct from 'approved' then
  update public.arlyx_project_message_media
    set delete_after=coalesce(delete_after,now())
    where project_id=new.id and deleted_at is null;
  insert into public.arlyx_media_cleanup_queue(media_id,storage_path)
    select m.id,m.storage_path from public.arlyx_project_message_media m
    where m.project_id=new.id and m.deleted_at is null
    on conflict(media_id) do nothing;
 end if;
 return new;
end; $$;
revoke all on function public.arlyx_queue_approved_project_media() from public,anon,authenticated;
drop trigger if exists arlyx_queue_approved_project_media on public.arlyx_projects;
create trigger arlyx_queue_approved_project_media after update of status on public.arlyx_projects
 for each row execute function public.arlyx_queue_approved_project_media();
comment on table public.arlyx_project_message_media is
 'Temporary image/video attachments in project conversations. Separate from official delivery files and retained text messages.';
comment on table public.arlyx_media_cleanup_queue is
 'Private service-role queue for removing message media from Supabase Storage after project approval.';
