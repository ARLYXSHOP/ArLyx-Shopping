-- Make the public profile view use caller permissions and RLS.
drop view if exists public.arlyx_public_profiles;
drop policy if exists "Public can read profiles marked public" on public.profiles;
create policy "Public can read profiles marked public" on public.profiles
for select to anon, authenticated using (contact_public = true);
revoke all on public.profiles from anon;
grant select (id, display_name, bio, avatar_url, website_url, contact_email, whatsapp_url, telegram_url, discord_url, instagram_url, facebook_url, linkedin_url, x_url, contact_public, seller_status, created_at) on public.profiles to anon;
create view public.arlyx_public_profiles with (security_invoker = true, security_barrier = true) as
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
from public.profiles where contact_public = true or id = (select auth.uid());
revoke all on public.arlyx_public_profiles from public;
grant select on public.arlyx_public_profiles to anon, authenticated;
