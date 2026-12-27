-- ARLYX SHOPPING independent marketplace schema. Safe to rerun.
create extension if not exists pgcrypto;
do $$ begin create type public.seller_status as enum ('pending','approved','rejected','suspended'); exception when duplicate_object then null; end $$;
create table if not exists public.profiles (
 id uuid primary key references auth.users(id) on delete cascade, display_name text not null,
 seller_status public.seller_status not null default 'pending', created_at timestamptz not null default now(),
 bio text not null default '', avatar_url text not null default '', website_url text not null default '',
 contact_email text not null default '', whatsapp_url text not null default '', telegram_url text not null default '',
 discord_url text not null default '', instagram_url text not null default '', facebook_url text not null default '',
 linkedin_url text not null default '', x_url text not null default '', contact_public boolean not null default false
);
create table if not exists public.buyer_profiles (
 user_id uuid primary key references auth.users(id) on delete cascade, display_name text not null default '',
 country text not null default '', created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.marketplace_admins (user_id uuid primary key references auth.users(id) on delete cascade, created_at timestamptz not null default now());
create table if not exists public.marketplace_products (
 id uuid primary key default gen_random_uuid(), creator_id uuid not null references public.profiles(id) on delete cascade,
 title text not null, category text not null, subtitle text not null default '', price_usd numeric(12,2) not null check(price_usd>=0),
 description text not null, features text not null default '', demo_url text not null default '', icon_path text not null default '',
 preview_paths jsonb not null default '[]'::jsonb, zip_path text not null, assets_inventory text not null default '',
 license_type text not null, third_party_resources text not null default '',
 moderation_status text not null default 'pending' check(moderation_status in ('pending','approved','rejected','changes_requested')),
 creator_visible boolean not null default true, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 withdrawn_at timestamptz, moderation_note text not null default '', moderation_reviewed_at timestamptz,
 moderation_reviewed_by uuid references auth.users(id), archive_check_status text not null default 'pending',
 archive_check_report jsonb not null default '{}'::jsonb, archive_sha256 text, archive_checked_at timestamptz,
 security_reviewed_at timestamptz, security_reviewed_by uuid references auth.users(id)
);
create table if not exists public.creator_messages (
 id uuid primary key default gen_random_uuid(), sender_id uuid not null references auth.users(id) on delete cascade,
 recipient_id uuid not null references auth.users(id) on delete cascade, body text not null check(length(body) between 1 and 5000),
 created_at timestamptz not null default now(), product_id uuid references public.marketplace_products(id) on delete set null
);
create table if not exists public.marketplace_orders (
 id uuid primary key default gen_random_uuid(), user_id uuid references auth.users(id) on delete set null,
 order_number text not null unique, status text not null default 'pending', currency text not null default 'USD',
 subtotal_usd numeric(12,2) not null check(subtotal_usd>=0), fees_usd numeric(12,2) not null default 0 check(fees_usd>=0),
 total_usd numeric(12,2) not null check(total_usd>=0), payment_provider text not null default 'pending',
 created_at timestamptz not null default now(), paid_at timestamptz
);
create table if not exists public.marketplace_order_items (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.marketplace_orders(id) on delete cascade,
 product_id uuid references public.marketplace_products(id) on delete set null, product_title text not null,
 quantity integer not null default 1 check(quantity>0), unit_price_usd numeric(12,2) not null check(unit_price_usd>=0),
 license_type text not null, created_at timestamptz not null default now()
);
create or replace function public.is_marketplace_admin()
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.marketplace_admins a where a.user_id=(select auth.uid()));
$$;
revoke all on function public.is_marketplace_admin() from public;
grant execute on function public.is_marketplace_admin() to authenticated;
alter table public.profiles enable row level security;
alter table public.buyer_profiles enable row level security;
alter table public.marketplace_admins enable row level security;
alter table public.marketplace_products enable row level security;
alter table public.creator_messages enable row level security;
alter table public.marketplace_orders enable row level security;
alter table public.marketplace_order_items enable row level security;
drop policy if exists "Users can read own creator profile" on public.profiles;
create policy "Users can read own creator profile" on public.profiles for select to authenticated using ((select auth.uid())=id or (select public.is_marketplace_admin()));
drop policy if exists "Users can create own creator profile" on public.profiles;
create policy "Users can create own creator profile" on public.profiles for insert to authenticated with check ((select auth.uid())=id);
drop policy if exists "Users can update own creator profile" on public.profiles;
create policy "Users can update own creator profile" on public.profiles for update to authenticated using ((select auth.uid())=id) with check ((select auth.uid())=id);
drop policy if exists "Users can manage own buyer profile" on public.buyer_profiles;
create policy "Users can manage own buyer profile" on public.buyer_profiles for all to authenticated using ((select auth.uid())=user_id) with check ((select auth.uid())=user_id);
drop policy if exists "Admins can read buyer profiles" on public.buyer_profiles;
create policy "Admins can read buyer profiles" on public.buyer_profiles for select to authenticated using ((select public.is_marketplace_admin()));
drop policy if exists "Admins can read admin allowlist" on public.marketplace_admins;
create policy "Admins can read admin allowlist" on public.marketplace_admins for select to authenticated using ((select auth.uid())=user_id);
drop policy if exists "Public can view approved products" on public.marketplace_products;
create policy "Public can view approved products" on public.marketplace_products for select to anon,authenticated using (moderation_status='approved' and creator_visible and withdrawn_at is null);
drop policy if exists "Creators can read own products" on public.marketplace_products;
create policy "Creators can read own products" on public.marketplace_products for select to authenticated using (creator_id=(select auth.uid()) or (select public.is_marketplace_admin()));
drop policy if exists "Approved sellers can submit products" on public.marketplace_products;
create policy "Approved sellers can submit products" on public.marketplace_products for insert to authenticated with check (creator_id=(select auth.uid()) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.seller_status='approved'));
drop policy if exists "Creators can update own products" on public.marketplace_products;
create policy "Creators can update own products" on public.marketplace_products for update to authenticated using (creator_id=(select auth.uid())) with check (creator_id=(select auth.uid()));
drop policy if exists "Admins can moderate products" on public.marketplace_products;
create policy "Admins can moderate products" on public.marketplace_products for update to authenticated using ((select public.is_marketplace_admin())) with check ((select public.is_marketplace_admin()));
drop policy if exists "Participants can read messages" on public.creator_messages;
create policy "Participants can read messages" on public.creator_messages for select to authenticated using ((select auth.uid()) in (sender_id,recipient_id) or (select public.is_marketplace_admin()));
drop policy if exists "Authenticated users can send messages" on public.creator_messages;
create policy "Authenticated users can send messages" on public.creator_messages for insert to authenticated with check (sender_id=(select auth.uid()) and recipient_id<>(select auth.uid()));
drop policy if exists "Users can read own orders" on public.marketplace_orders;
create policy "Users can read own orders" on public.marketplace_orders for select to authenticated using (user_id=(select auth.uid()) or (select public.is_marketplace_admin()));
drop policy if exists "Admins can read order items" on public.marketplace_order_items;
create policy "Admins can read order items" on public.marketplace_order_items for select to authenticated using ((select public.is_marketplace_admin()));
drop policy if exists "Buyers can read own order items" on public.marketplace_order_items;
create policy "Buyers can read own order items" on public.marketplace_order_items for select to authenticated using (exists(select 1 from public.marketplace_orders o where o.id=order_id and o.user_id=(select auth.uid())));
grant usage on schema public to anon,authenticated;
grant select on public.marketplace_products to anon,authenticated;
grant select,insert,update on public.profiles,public.buyer_profiles to authenticated;
grant select,insert,update on public.marketplace_products to authenticated;
grant select,insert on public.creator_messages to authenticated;
grant select on public.marketplace_admins,public.marketplace_orders,public.marketplace_order_items to authenticated;
