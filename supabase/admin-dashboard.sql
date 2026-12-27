-- ARLYX SHOPPING — central administrator dashboard
-- Run in Supabase SQL Editor. Safe to rerun.
alter table public.profiles enable row level security;
alter table public.buyer_profiles enable row level security;
alter table public.marketplace_orders enable row level security;
alter table public.marketplace_order_items enable row level security;

drop policy if exists "Marketplace admins can view buyer profiles" on public.buyer_profiles;
create policy "Marketplace admins can view buyer profiles"
  on public.buyer_profiles for select to authenticated
  using ((select public.is_marketplace_admin()));

drop policy if exists "Marketplace admins can view all orders" on public.marketplace_orders;
create policy "Marketplace admins can view all orders"
  on public.marketplace_orders for select to authenticated
  using ((select public.is_marketplace_admin()));

drop policy if exists "Marketplace admins can view all order items" on public.marketplace_order_items;
create policy "Marketplace admins can view all order items"
  on public.marketplace_order_items for select to authenticated
  using ((select public.is_marketplace_admin()));

grant select on public.profiles, public.buyer_profiles,
  public.marketplace_orders, public.marketplace_order_items to authenticated;

-- Limit admin browser writes to the moderation fields only.
grant update (moderation_status, moderation_note, moderation_reviewed_at, moderation_reviewed_by)
  on public.marketplace_products to authenticated;
