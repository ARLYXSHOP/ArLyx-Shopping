CREATE OR REPLACE FUNCTION public.guard_marketplace_sensitive_fields()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_backend boolean := current_setting('request.jwt.claim.role', true) = 'service_role';
BEGIN
  IF TG_TABLE_NAME = 'profiles' THEN
    IF TG_OP = 'INSERT' AND NEW.seller_status <> 'pending' THEN
      RAISE EXCEPTION 'Seller status must start as pending';
    END IF;
    IF TG_OP = 'UPDATE'
       AND NEW.seller_status IS DISTINCT FROM OLD.seller_status
       AND NOT (SELECT public.is_marketplace_admin()) THEN
      RAISE EXCEPTION 'Only marketplace admins can change seller status';
    END IF;
  ELSIF TG_TABLE_NAME = 'marketplace_products' THEN
    IF TG_OP = 'INSERT' THEN
      IF NOT (SELECT public.is_marketplace_admin()) AND NOT v_backend THEN
        NEW.moderation_status := 'pending';
        NEW.moderation_note := '';
        NEW.moderation_reviewed_at := NULL;
        NEW.moderation_reviewed_by := NULL;
        NEW.archive_check_status := 'pending';
        NEW.archive_check_report := '{}'::jsonb;
        NEW.archive_sha256 := NULL;
        NEW.archive_checked_at := NULL;
        NEW.security_reviewed_at := NULL;
        NEW.security_reviewed_by := NULL;
      END IF;
    ELSIF TG_OP = 'UPDATE' AND NOT (SELECT public.is_marketplace_admin()) THEN
      IF v_backend THEN
        IF NEW.id IS DISTINCT FROM OLD.id
          OR NEW.creator_id IS DISTINCT FROM OLD.creator_id
          OR NEW.title IS DISTINCT FROM OLD.title
          OR NEW.category IS DISTINCT FROM OLD.category
          OR NEW.subtitle IS DISTINCT FROM OLD.subtitle
          OR NEW.price_usd IS DISTINCT FROM OLD.price_usd
          OR NEW.description IS DISTINCT FROM OLD.description
          OR NEW.features IS DISTINCT FROM OLD.features
          OR NEW.demo_url IS DISTINCT FROM OLD.demo_url
          OR NEW.icon_path IS DISTINCT FROM OLD.icon_path
          OR NEW.preview_paths IS DISTINCT FROM OLD.preview_paths
          OR NEW.zip_path IS DISTINCT FROM OLD.zip_path
          OR NEW.assets_inventory IS DISTINCT FROM OLD.assets_inventory
          OR NEW.license_type IS DISTINCT FROM OLD.license_type
          OR NEW.third_party_resources IS DISTINCT FROM OLD.third_party_resources
          OR NEW.withdrawn_at IS DISTINCT FROM OLD.withdrawn_at
          OR NEW.creator_visible IS DISTINCT FROM OLD.creator_visible THEN
          RAISE EXCEPTION 'Backend archive screening may only update screening and moderation fields';
        END IF;
        IF OLD.withdrawn_at IS NOT NULL THEN
          RAISE EXCEPTION 'Withdrawn products cannot be screened or republished';
        END IF;
      ELSE
        IF OLD.withdrawn_at IS NOT NULL THEN
          RAISE EXCEPTION 'Withdrawn products cannot be edited or republished';
        END IF;
        IF NEW.creator_id IS DISTINCT FROM OLD.creator_id
          OR NEW.moderation_status IS DISTINCT FROM OLD.moderation_status
          OR NEW.moderation_note IS DISTINCT FROM OLD.moderation_note
          OR NEW.moderation_reviewed_at IS DISTINCT FROM OLD.moderation_reviewed_at
          OR NEW.moderation_reviewed_by IS DISTINCT FROM OLD.moderation_reviewed_by
          OR NEW.archive_check_status IS DISTINCT FROM OLD.archive_check_status
          OR NEW.archive_check_report IS DISTINCT FROM OLD.archive_check_report
          OR NEW.archive_sha256 IS DISTINCT FROM OLD.archive_sha256
          OR NEW.archive_checked_at IS DISTINCT FROM OLD.archive_checked_at
          OR NEW.security_reviewed_at IS DISTINCT FROM OLD.security_reviewed_at
          OR NEW.security_reviewed_by IS DISTINCT FROM OLD.security_reviewed_by THEN
          RAISE EXCEPTION 'Protected product fields cannot be changed by creators';
        END IF;
        IF NEW.withdrawn_at IS DISTINCT FROM OLD.withdrawn_at THEN
          IF OLD.withdrawn_at IS NULL AND NEW.withdrawn_at IS NOT NULL THEN
            NEW.withdrawn_at := now();
            NEW.creator_visible := false;
          ELSE
            RAISE EXCEPTION 'Product withdrawal cannot be reversed by creators';
          END IF;
        END IF;
        IF NEW.title IS DISTINCT FROM OLD.title
          OR NEW.category IS DISTINCT FROM OLD.category
          OR NEW.subtitle IS DISTINCT FROM OLD.subtitle
          OR NEW.price_usd IS DISTINCT FROM OLD.price_usd
          OR NEW.description IS DISTINCT FROM OLD.description
          OR NEW.features IS DISTINCT FROM OLD.features
          OR NEW.demo_url IS DISTINCT FROM OLD.demo_url
          OR NEW.icon_path IS DISTINCT FROM OLD.icon_path
          OR NEW.preview_paths IS DISTINCT FROM OLD.preview_paths
          OR NEW.zip_path IS DISTINCT FROM OLD.zip_path
          OR NEW.assets_inventory IS DISTINCT FROM OLD.assets_inventory
          OR NEW.license_type IS DISTINCT FROM OLD.license_type
          OR NEW.third_party_resources IS DISTINCT FROM OLD.third_party_resources THEN
          NEW.moderation_status := 'pending';
          NEW.moderation_note := 'Modification en attente de modération';
          NEW.moderation_reviewed_at := NULL;
          NEW.moderation_reviewed_by := NULL;
          NEW.archive_check_status := 'pending';
          NEW.archive_check_report := '{}'::jsonb;
          NEW.archive_sha256 := NULL;
          NEW.archive_checked_at := NULL;
          NEW.security_reviewed_at := NULL;
          NEW.security_reviewed_by := NULL;
        END IF;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;
