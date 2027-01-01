-- ARLYX: protect commissioned applications from unauthorized republication.
create table if not exists public.arlyx_project_reuse_permissions (
 id uuid primary key default gen_random_uuid(),
 project_id uuid not null references public.arlyx_projects(id) on delete cascade,
 creator_id uuid not null references auth.users(id),
 authorized_user_id uuid not null references auth.users(id),
 scope text not null default 'marketplace_resale' check(scope in ('marketplace_resale','public_redistribution','modification_and_resale')),
 note text not null default '', revoked_at timestamptz, created_at timestamptz not null default now(),
 check(creator_id <> authorized_user_id), unique(project_id,authorized_user_id,scope)
);
alter table public.arlyx_project_reuse_permissions enable row level security;
create policy "Project parties read reuse permissions" on public.arlyx_project_reuse_permissions for select to authenticated using(auth.uid()=creator_id or auth.uid()=authorized_user_id);
create policy "Original creator grants reuse permission" on public.arlyx_project_reuse_permissions for insert to authenticated with check(creator_id=auth.uid() and exists(select 1 from public.arlyx_projects p where p.id=project_id and p.creator_id=auth.uid() and p.client_id=authorized_user_id and p.status='approved'));
create policy "Original creator revokes reuse permission" on public.arlyx_project_reuse_permissions for update to authenticated using(creator_id=auth.uid()) with check(creator_id=auth.uid());
revoke delete on public.arlyx_project_reuse_permissions from anon,authenticated;
grant select,insert,update on public.arlyx_project_reuse_permissions to authenticated;
alter table public.marketplace_products add column if not exists source_project_id uuid references public.arlyx_projects(id) on delete restrict;
create or replace function public.arlyx_validate_project_republication()
returns trigger language plpgsql security invoker set search_path=public as $$
begin
 if new.source_project_id is not null and not exists(
  select 1 from public.arlyx_projects p join public.arlyx_project_reuse_permissions rp
   on rp.project_id=p.id and rp.creator_id=p.creator_id and rp.authorized_user_id=new.creator_id
   and rp.scope in ('marketplace_resale','modification_and_resale') and rp.revoked_at is null
  where p.id=new.source_project_id and p.client_id=new.creator_id and p.status='approved'
 ) then
  raise exception 'Republication of a commissioned ARLYX project requires explicit permission from its original creator.' using errcode='42501';
 end if;
 return new;
end; $$;
drop trigger if exists arlyx_validate_project_republication on public.marketplace_products;
create trigger arlyx_validate_project_republication before insert or update of source_project_id,creator_id on public.marketplace_products for each row execute function public.arlyx_validate_project_republication();
comment on column public.marketplace_products.source_project_id is 'Links a listing derived from an ARLYX commissioned project. Client resale requires current explicit permission from the original creator.';
comment on table public.arlyx_project_reuse_permissions is 'Explicit, revocable authorization by the original creator for a client to redistribute or resell a commissioned project.';
