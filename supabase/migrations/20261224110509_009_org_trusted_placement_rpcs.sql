-- Migration 009: Service-role-only trusted placement link/detach helpers for M7 Organization Edge Functions

CREATE OR REPLACE FUNCTION public.service_link_placement_to_org(
  p_placement_id uuid,
  p_org_id uuid,
  p_user_id uuid
)
RETURNS public.ojt_placements
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row public.ojt_placements;
BEGIN
  PERFORM set_config('app.trusted_mutation', 'true', true);

  UPDATE public.ojt_placements
  SET
    organization_id = p_org_id,
    linked_to_org_at = now(),
    org_detached_at = NULL
  WHERE id = p_placement_id
    AND user_id = p_user_id
    AND organization_id IS NULL
    AND status = 'active'
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Eligible personal placement not found for organization linking'
      USING ERRCODE = '22023';
  END IF;

  RETURN v_row;
END;
$$;

CREATE OR REPLACE FUNCTION public.service_detach_member_placements(
  p_org_id uuid,
  p_user_id uuid
)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count int;
BEGIN
  PERFORM set_config('app.trusted_mutation', 'true', true);

  UPDATE public.ojt_placements
  SET org_detached_at = now()
  WHERE organization_id = p_org_id
    AND user_id = p_user_id
    AND org_detached_at IS NULL;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.service_link_placement_to_org(uuid, uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.service_detach_member_placements(uuid, uuid) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.service_link_placement_to_org(uuid, uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.service_detach_member_placements(uuid, uuid) TO service_role;
