-- Migration 007: Atomic primary placement switcher (Q6)
-- Runs as SECURITY INVOKER so all existing ojt_placements RLS policies & column-guard triggers remain enforced.

CREATE OR REPLACE FUNCTION public.set_primary_placement(p_placement_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.ojt_placements
    WHERE id = p_placement_id
      AND user_id = v_uid
      AND status <> 'archived'
  ) THEN
    RAISE EXCEPTION 'Target placement not found or cannot be set as primary'
      USING ERRCODE = '22023';
  END IF;

  UPDATE public.ojt_placements
  SET is_primary = false
  WHERE user_id = v_uid
    AND is_primary = true
    AND id <> p_placement_id;

  UPDATE public.ojt_placements
  SET is_primary = true
  WHERE id = p_placement_id
    AND user_id = v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.set_primary_placement(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_primary_placement(uuid) TO authenticated;
