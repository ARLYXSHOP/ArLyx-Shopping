CREATE OR REPLACE FUNCTION public.admin_moderate_marketplace_product(
  p_product_id uuid,
  p_status text,
  p_note text DEFAULT ''
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_product public.marketplace_products%ROWTYPE;
BEGIN
  IF NOT (SELECT public.is_marketplace_admin()) THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF p_status NOT IN ('approved','rejected','changes_requested') THEN
    RAISE EXCEPTION 'Invalid moderation status';
  END IF;
  SELECT * INTO v_product FROM public.marketplace_products WHERE id = p_product_id FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  IF p_status = 'approved' AND (
    v_product.archive_check_status <> 'passed'
    OR v_product.archive_sha256 IS NULL
    OR v_product.archive_checked_at IS NULL
  ) THEN
    RAISE EXCEPTION 'Archive structural screening must pass before approval';
  END IF;
  UPDATE public.marketplace_products
  SET moderation_status = p_status,
      moderation_note = coalesce(p_note,''),
      moderation_reviewed_at = now(),
      moderation_reviewed_by = (SELECT auth.uid()),
      updated_at = now()
  WHERE id = p_product_id;
  RETURN true;
END;
$function$;