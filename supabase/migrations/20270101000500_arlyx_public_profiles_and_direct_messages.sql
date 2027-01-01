-- Public-safe profile projection and authenticated one-to-one messages.
-- Private profile columns remain in public.profiles and are not exposed by this view.

create table if not exists public.arlyx_direct_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint arlyx_direct_messages_no_self_message check (sender_id <> recipient_id)
);
create index if not exists arlyx_direct_messages_sender_created_idx on public.arlyx_direct_messages(sender_id, created_at desc);
create index if not exists arlyx_direct_messages_recipient_created_idx on public.arlyx_direct_messages(recipient_id, created_at desc);
alter table public.arlyx_direct_messages enable row level security;
revoke all on public.arlyx_direct_messages from anon;
grant select, insert on public.arlyx_direct_messages to authenticated;
drop policy if exists "Participants read their direct messages" on public.arlyx_direct_messages;
create policy "Participants read their direct messages" on public.arlyx_direct_messages for select to authenticated
using ((select auth.uid()) = sender_id or (select auth.uid()) = recipient_id);
drop policy if exists "Signed-in users send direct messages" on public.arlyx_direct_messages;
create policy "Signed-in users send direct messages" on public.arlyx_direct_messages for insert to authenticated
with check ((select auth.uid()) = sender_id and (select auth.uid()) <> recipient_id);
drop policy if exists "Recipients mark direct messages read" on public.arlyx_direct_messages;
create policy "Recipients mark direct messages read" on public.arlyx_direct_messages for update to authenticated
using ((select auth.uid()) = recipient_id)
with check ((select auth.uid()) = recipient_id);
revoke update on public.arlyx_direct_messages from authenticated;
grant update (read_at) on public.arlyx_direct_messages to authenticated;

create or replace view public.arlyx_public_profiles with (security_barrier = true) as
select id, display_name, bio, avatar_url, website_url,
 case when contact_public then contact_email else null end as contact_email,
 case when contact_public then whatsapp_url else null end as whatsapp_url,
 case when contact_public then telegram_url else null end as telegram_url,
 case when contact_public then discord_url else null end as discord_url,
 case when contact_public then instagram_url else null end as instagram_url,
 case when contact_public then facebook_url else null end as facebook_url,
 case when contact_public then linkedin_url else null end as linkedin_url,
 case when contact_public then x_url else null end as x_url,
 seller_status, created_at
from public.profiles
where contact_public = true or id = (select auth.uid());
revoke all on public.arlyx_public_profiles from public;
grant select on public.arlyx_public_profiles to anon, authenticated;
