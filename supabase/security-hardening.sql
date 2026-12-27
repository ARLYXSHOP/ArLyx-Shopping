-- ARLYX SHOPPING security hardening migration
create or replace function public.guard_marketplace_sensitive_fields()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='profiles' then
   if tg_op='INSERT' and new.seller_status <> 'pending' then raise exception 'Seller status must start as pending'; end if;
   if tg_op='UPDATE' and new.seller_status is distinct from old.seller_status and not (select public.is_marketplace_admin()) then
     raise exception 'Only marketplace admins can change seller status';
   end if;
 elsif tg_table_name='marketplace_products' then
   if tg_op='UPDATE' and not (select public.is_marketplace_admin()) then
     if new.creator_id is distinct from old.creator_id
       or new.moderation_status is distinct from old.moderation_status
       or new.moderation_note is distinct from old.moderation_note
       or new.moderation_reviewed_at is distinct from old.moderation_reviewed_at
       or new.moderation_reviewed_by is distinct from old.moderation_reviewed_by
       or new.archive_check_status is distinct from old.archive_check_status
       or new.archive_check_report is distinct from old.archive_check_report
       or new.archive_sha256 is distinct from old.archive_sha256
       or new.archive_checked_at is distinct from old.archive_checked_at
       or new.security_reviewed_at is distinct from old.security_reviewed_at
       or new.security_reviewed_by is distinct from old.security_reviewed_by then
       raise exception 'Protected product fields cannot be changed by creators';
     end if;
   end if;
 end if;
 return new;
end; $$;
drop trigger if exists guard_profile_sensitive_fields on public.profiles;
create trigger guard_profile_sensitive_fields before insert or update on public.profiles for each row execute function public.guard_marketplace_sensitive_fields();
drop trigger if exists guard_product_sensitive_fields on public.marketplace_products;
create trigger guard_product_sensitive_fields before update on public.marketplace_products for each row execute function public.guard_marketplace_sensitive_fields();

create or replace function public.admin_moderate_marketplace_product(p_product_id uuid,p_status text,p_note text default '')
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not (select public.is_marketplace_admin()) then raise exception 'Not authorized'; end if;
 if p_status not in ('approved','rejected','changes_requested') then raise exception 'Invalid moderation status'; end if;
 update public.marketplace_products set moderation_status=p_status,moderation_note=coalesce(p_note,''),moderation_reviewed_at=now(),moderation_reviewed_by=(select auth.uid()),updated_at=now() where id=p_product_id;
 return found;
end; $$;
revoke all on function public.admin_moderate_marketplace_product(uuid,text,text) from public,anon;
grant execute on function public.admin_moderate_marketplace_product(uuid,text,text) to authenticated;
revoke update on public.profiles from authenticated;
grant update (display_name,bio,avatar_url,website_url,contact_email,whatsapp_url,telegram_url,discord_url,instagram_url,facebook_url,linkedin_url,x_url,contact_public) on public.profiles to authenticated;
revoke update on public.marketplace_products from authenticated;
grant update (title,category,subtitle,price_usd,description,features,demo_url,icon_path,preview_paths,zip_path,assets_inventory,license_type,third_party_resources,creator_visible,withdrawn_at,updated_at) on public.marketplace_products to authenticated;
