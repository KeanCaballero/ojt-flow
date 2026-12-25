-- Migration 011: Service-role-only account erasure RPC for M11 Personal Data Center
-- Safely sets app.allow_erasure = 'true' to erase append-only personal attendance records,
-- returns storage paths in 'ojt-attachments' for bucket cleanup, guards sole org_admin,
-- and either deletes or tombstones public.profiles when org compliance FK references exist.

CREATE OR REPLACE FUNCTION public.service_erase_user_account(
  p_user_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_blocking_org text;
  v_storage_paths text[];
  v_has_org_refs boolean := false;
BEGIN
  -- 1. Block erasure if user is the sole active org_admin of an org with other active members
  SELECT o.name INTO v_blocking_org
  FROM public.organization_members m
  JOIN public.organizations o ON o.id = m.organization_id
  WHERE m.user_id = p_user_id
    AND m.role = 'org_admin'
    AND m.status = 'active'
    AND (
      SELECT count(*)
      FROM public.organization_members m2
      WHERE m2.organization_id = m.organization_id
        AND m2.role = 'org_admin'
        AND m2.status = 'active'
    ) <= 1
    AND EXISTS (
      SELECT 1
      FROM public.organization_members m3
      WHERE m3.organization_id = m.organization_id
        AND m3.user_id <> p_user_id
        AND m3.status = 'active'
    )
  LIMIT 1;

  IF v_blocking_org IS NOT NULL THEN
    RAISE EXCEPTION 'Transfer Organization Admin role in "%" before deleting your account.', v_blocking_org
      USING ERRCODE = '22023';
  END IF;

  -- 2. Enable trusted erasure flags for this transaction only (SET LOCAL semantics)
  PERFORM set_config('app.allow_erasure', 'true', true);
  PERFORM set_config('app.trusted_mutation', 'true', true);

  -- 3. Collect all user attachment storage paths before deleting attachment rows
  SELECT COALESCE(array_agg(storage_path), ARRAY[]::text[])
  INTO v_storage_paths
  FROM public.accomplishment_attachments
  WHERE user_id = p_user_id;

  -- 4. Erase user-owned personal records cleanly (respecting FK order)
  DELETE FROM public.accomplishment_attachments WHERE user_id = p_user_id;
  DELETE FROM public.accomplishment_comments WHERE author_id = p_user_id;
  DELETE FROM public.daily_accomplishments WHERE user_id = p_user_id;
  DELETE FROM public.verification_share_links WHERE user_id = p_user_id;
  DELETE FROM public.notifications WHERE user_id = p_user_id;
  DELETE FROM public.push_subscriptions WHERE user_id = p_user_id;
  DELETE FROM public.qr_scan_attempts WHERE user_id = p_user_id;
  DELETE FROM public.report_templates WHERE owner_user_id = p_user_id;
  DELETE FROM public.attendance_adjustments WHERE user_id = p_user_id;
  DELETE FROM public.correction_requests WHERE user_id = p_user_id;
  DELETE FROM public.supervisor_approvals WHERE intern_user_id = p_user_id;
  DELETE FROM public.attendance_events WHERE user_id = p_user_id;
  DELETE FROM public.ojt_placements WHERE user_id = p_user_id;

  -- 5. End any active memberships
  UPDATE public.organization_members
  SET status = 'left', left_at = COALESCE(left_at, now())
  WHERE user_id = p_user_id AND status = 'active';

  -- 6. Check whether org-compliance ON DELETE RESTRICT references remain pointing to profiles(id)
  SELECT (
    EXISTS (SELECT 1 FROM public.organizations WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.organization_members WHERE user_id = p_user_id)
    OR EXISTS (SELECT 1 FROM public.organization_invitations WHERE invited_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.qr_sessions WHERE created_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.supervisor_assignments WHERE supervisor_user_id = p_user_id OR intern_user_id = p_user_id OR assigned_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.supervisor_approvals WHERE supervisor_user_id = p_user_id)
    OR EXISTS (SELECT 1 FROM public.correction_requests WHERE reviewed_by = p_user_id)
    OR EXISTS (SELECT 1 FROM public.attendance_adjustments WHERE applied_by = p_user_id)
  ) INTO v_has_org_refs;

  IF v_has_org_refs THEN
    -- Tombstone & scrub all PII while preserving referential integrity for org compliance
    UPDATE public.profiles
    SET
      full_name = 'Deleted User',
      email = 'deleted+' || p_user_id::text || '@deleted.invalid',
      avatar_url = NULL,
      school_name = NULL,
      course_program = NULL,
      student_id_number = NULL,
      notification_prefs = '{}'::jsonb,
      deleted_at = now(),
      updated_at = now()
    WHERE id = p_user_id;
  ELSE
    DELETE FROM public.profiles WHERE id = p_user_id;
  END IF;

  RETURN jsonb_build_object(
    'erased', true,
    'tombstoned', v_has_org_refs,
    'storage_paths', to_jsonb(v_storage_paths)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.service_erase_user_account(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.service_erase_user_account(uuid) TO service_role;
