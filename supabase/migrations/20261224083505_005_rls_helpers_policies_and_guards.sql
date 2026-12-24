-- Migration 005: Private RLS Helpers, Forced RLS on All 22 Tables, Column-Guard Triggers, Storage RLS & Scoped RPCs

-- =============================================================================
-- 1. Private SECURITY DEFINER RLS Helpers (unexposed schema, fixed search_path)
-- =============================================================================

CREATE OR REPLACE FUNCTION private.is_org_member(p_org_id uuid, p_roles text[] DEFAULT NULL)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members m
    WHERE m.organization_id = p_org_id
      AND m.user_id = (SELECT auth.uid())
      AND m.status = 'active'
      AND (p_roles IS NULL OR m.role = ANY(p_roles))
  );
$$;

CREATE OR REPLACE FUNCTION private.is_assigned_supervisor(p_placement_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.supervisor_assignments sa
    JOIN public.ojt_placements p
      ON p.id = sa.placement_id
     AND p.organization_id = sa.organization_id
     AND p.user_id = sa.intern_user_id
    JOIN public.organization_members m
      ON m.organization_id = sa.organization_id
     AND m.user_id = sa.supervisor_user_id
     AND m.status = 'active'
     AND m.role IN ('supervisor', 'org_admin')
    WHERE sa.placement_id = p_placement_id
      AND sa.supervisor_user_id = (SELECT auth.uid())
      AND sa.is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION private.is_org_admin_for_placement(p_placement_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.ojt_placements p
    WHERE p.id = p_placement_id
      AND p.organization_id IS NOT NULL
      AND private.is_org_member(p.organization_id, ARRAY['org_admin'])
  );
$$;

CREATE OR REPLACE FUNCTION private.can_manage_org_qr(p_org_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organizations o
    WHERE o.id = p_org_id
      AND (
        private.is_org_member(o.id, ARRAY['org_admin'])
        OR (
          private.is_org_member(o.id, ARRAY['supervisor'])
          AND LOWER(COALESCE(o.settings->>'allow_supervisor_qr', '')) = 'true'
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION private.is_org_member(uuid, text[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_assigned_supervisor(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.is_org_admin_for_placement(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION private.can_manage_org_qr(uuid) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION private.is_org_member(uuid, text[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_assigned_supervisor(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.is_org_admin_for_placement(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.can_manage_org_qr(uuid) TO authenticated, service_role;

-- =============================================================================
-- 2. Enable & Force Row Level Security on All 22 Public Tables
-- =============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles FORCE ROW LEVEL SECURITY;

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations FORCE ROW LEVEL SECURITY;

ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members FORCE ROW LEVEL SECURITY;

ALTER TABLE public.organization_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_invitations FORCE ROW LEVEL SECURITY;

ALTER TABLE public.ojt_placements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ojt_placements FORCE ROW LEVEL SECURITY;

ALTER TABLE public.work_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.work_schedules FORCE ROW LEVEL SECURITY;

ALTER TABLE public.holidays ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.holidays FORCE ROW LEVEL SECURITY;

ALTER TABLE public.supervisor_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supervisor_assignments FORCE ROW LEVEL SECURITY;

ALTER TABLE public.qr_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_sessions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.attendance_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_events FORCE ROW LEVEL SECURITY;

ALTER TABLE public.correction_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.correction_requests FORCE ROW LEVEL SECURITY;

ALTER TABLE public.attendance_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attendance_adjustments FORCE ROW LEVEL SECURITY;

ALTER TABLE public.qr_scan_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.qr_scan_attempts FORCE ROW LEVEL SECURITY;

ALTER TABLE public.supervisor_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.supervisor_approvals FORCE ROW LEVEL SECURITY;

ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs FORCE ROW LEVEL SECURITY;

ALTER TABLE public.daily_accomplishments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_accomplishments FORCE ROW LEVEL SECURITY;

ALTER TABLE public.accomplishment_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accomplishment_attachments FORCE ROW LEVEL SECURITY;

ALTER TABLE public.accomplishment_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.accomplishment_comments FORCE ROW LEVEL SECURITY;

ALTER TABLE public.report_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.report_templates FORCE ROW LEVEL SECURITY;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications FORCE ROW LEVEL SECURITY;

ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.push_subscriptions FORCE ROW LEVEL SECURITY;

ALTER TABLE public.verification_share_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_share_links FORCE ROW LEVEL SECURITY;

-- =============================================================================
-- 3. BEFORE UPDATE Column-Guard Triggers (Prevent Partial-Column Tampering)
-- =============================================================================

CREATE OR REPLACE FUNCTION public.guard_profiles_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_setting('app.trusted_mutation', true) = 'true' THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.auth_user_id IS DISTINCT FROM OLD.auth_user_id
     OR NEW.email IS DISTINCT FROM OLD.email
     OR NEW.deleted_at IS DISTINCT FROM OLD.deleted_at
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Cannot directly modify protected profile columns'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_column_guard
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profiles_update();

CREATE OR REPLACE FUNCTION public.guard_ojt_placements_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_uid uuid;
  v_is_owner boolean;
  v_is_org_admin boolean;
BEGIN
  IF current_setting('app.trusted_mutation', true) = 'true' THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.linked_to_org_at IS DISTINCT FROM OLD.linked_to_org_at
     OR NEW.org_detached_at IS DISTINCT FROM OLD.org_detached_at
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Cannot directly modify system or organization link columns on ojt_placements'
      USING ERRCODE = '42501';
  END IF;

  v_uid := (SELECT auth.uid());
  v_is_owner := COALESCE(OLD.user_id = v_uid, false);
  v_is_org_admin := (
    OLD.organization_id IS NOT NULL
    AND private.is_org_member(OLD.organization_id, ARRAY['org_admin'])
  );

  IF OLD.organization_id IS NULL THEN
    -- Personal placement: owner may update non-system columns except org-only flag
    IF NOT v_is_owner THEN
      RAISE EXCEPTION 'Only placement owner may update a personal placement' USING ERRCODE = '42501';
    END IF;
    IF NEW.include_pre_org_in_approved IS DISTINCT FROM OLD.include_pre_org_in_approved THEN
      RAISE EXCEPTION 'Cannot modify include_pre_org_in_approved on a personal placement' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  -- Org-linked placement: once detached, strictly read-only for clients
  IF OLD.org_detached_at IS NOT NULL THEN
    RAISE EXCEPTION 'Detached organization placement is read-only' USING ERRCODE = '42501';
  END IF;

  IF v_is_org_admin AND NOT v_is_owner THEN
    IF NEW.is_primary IS DISTINCT FROM OLD.is_primary
       OR NEW.required_hours IS DISTINCT FROM OLD.required_hours
       OR NEW.start_date IS DISTINCT FROM OLD.start_date
       OR NEW.expected_end_date IS DISTINCT FROM OLD.expected_end_date
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.supervisor_name IS DISTINCT FROM OLD.supervisor_name
       OR NEW.supervisor_email IS DISTINCT FROM OLD.supervisor_email
       OR NEW.supervisor_title IS DISTINCT FROM OLD.supervisor_title THEN
      RAISE EXCEPTION 'Org Admin cannot alter intern-owned placement fields' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF v_is_owner AND NOT v_is_org_admin THEN
    IF NEW.company_name IS DISTINCT FROM OLD.company_name
       OR NEW.company_address IS DISTINCT FROM OLD.company_address
       OR NEW.department IS DISTINCT FROM OLD.department
       OR NEW.timezone IS DISTINCT FROM OLD.timezone
       OR NEW.include_pre_org_in_approved IS DISTINCT FROM OLD.include_pre_org_in_approved
       OR NEW.status IS DISTINCT FROM OLD.status
       OR NEW.start_date IS DISTINCT FROM OLD.start_date
       OR NEW.title IS DISTINCT FROM OLD.title
       OR NEW.supervisor_name IS DISTINCT FROM OLD.supervisor_name
       OR NEW.supervisor_email IS DISTINCT FROM OLD.supervisor_email
       OR NEW.supervisor_title IS DISTINCT FROM OLD.supervisor_title THEN
      RAISE EXCEPTION 'Intern may only update is_primary, required_hours, or expected_end_date on an active org placement'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_ojt_placements_column_guard
  BEFORE UPDATE ON public.ojt_placements
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_ojt_placements_update();

CREATE OR REPLACE FUNCTION public.guard_notifications_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_setting('app.trusted_mutation', true) = 'true' THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.type IS DISTINCT FROM OLD.type
     OR NEW.title IS DISTINCT FROM OLD.title
     OR NEW.body IS DISTINCT FROM OLD.body
     OR NEW.action_url IS DISTINCT FROM OLD.action_url
     OR NEW.metadata IS DISTINCT FROM OLD.metadata
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Notifications only allow updating read_at' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_notifications_column_guard
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_notifications_update();

CREATE OR REPLACE FUNCTION public.guard_correction_requests_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_setting('app.trusted_mutation', true) = 'true' THEN
    RETURN NEW;
  END IF;

  IF OLD.status <> 'pending' OR NEW.status <> 'withdrawn' THEN
    RAISE EXCEPTION 'Client updates on correction_requests may only transition pending to withdrawn'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.placement_id IS DISTINCT FROM OLD.placement_id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.business_date IS DISTINCT FROM OLD.business_date
     OR NEW.target_event_id IS DISTINCT FROM OLD.target_event_id
     OR NEW.requested_type IS DISTINCT FROM OLD.requested_type
     OR NEW.requested_payload IS DISTINCT FROM OLD.requested_payload
     OR NEW.reason IS DISTINCT FROM OLD.reason
     OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
     OR NEW.review_comment IS DISTINCT FROM OLD.review_comment
     OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Cannot alter fields when withdrawing a correction request' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_correction_requests_column_guard
  BEFORE UPDATE ON public.correction_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_correction_requests_update();

CREATE OR REPLACE FUNCTION public.guard_qr_sessions_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_setting('app.trusted_mutation', true) = 'true' THEN
    RETURN NEW;
  END IF;

  IF OLD.is_active <> true THEN
    RAISE EXCEPTION 'QR session is already inactive or revoked' USING ERRCODE = '42501';
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.created_by IS DISTINCT FROM OLD.created_by
     OR NEW.label IS DISTINCT FROM OLD.label
     OR NEW.mode IS DISTINCT FROM OLD.mode
     OR NEW.rotation_seconds IS DISTINCT FROM OLD.rotation_seconds
     OR NEW.allowed_actions IS DISTINCT FROM OLD.allowed_actions
     OR NEW.starts_at IS DISTINCT FROM OLD.starts_at
     OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.is_active <> false
     OR NEW.revoked_at IS NULL THEN
    RAISE EXCEPTION 'Client updates on qr_sessions may only revoke an active session' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_qr_sessions_column_guard
  BEFORE UPDATE ON public.qr_sessions
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_qr_sessions_update();

CREATE OR REPLACE FUNCTION public.guard_org_invitations_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_setting('app.trusted_mutation', true) = 'true' THEN
    RETURN NEW;
  END IF;

  IF OLD.status <> 'pending' OR NEW.status <> 'revoked' THEN
    RAISE EXCEPTION 'Client updates on organization_invitations may only revoke pending invites'
      USING ERRCODE = '42501';
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.email IS DISTINCT FROM OLD.email
     OR NEW.invited_role IS DISTINCT FROM OLD.invited_role
     OR NEW.token_hash IS DISTINCT FROM OLD.token_hash
     OR NEW.invited_by IS DISTINCT FROM OLD.invited_by
     OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
     OR NEW.accepted_at IS DISTINCT FROM OLD.accepted_at
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Cannot modify immutable columns on organization_invitations' USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_org_invitations_column_guard
  BEFORE UPDATE ON public.organization_invitations
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_org_invitations_update();

CREATE OR REPLACE FUNCTION public.guard_verification_share_links_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_setting('app.trusted_mutation', true) = 'true' THEN
    RETURN NEW;
  END IF;

  IF OLD.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'Verification share link is already revoked' USING ERRCODE = '42501';
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.placement_id IS DISTINCT FROM OLD.placement_id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.token_hash IS DISTINCT FROM OLD.token_hash
     OR NEW.label IS DISTINCT FROM OLD.label
     OR NEW.period_start IS DISTINCT FROM OLD.period_start
     OR NEW.period_end IS DISTINCT FROM OLD.period_end
     OR NEW.include_shared_journal IS DISTINCT FROM OLD.include_shared_journal
     OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
     OR NEW.view_count IS DISTINCT FROM OLD.view_count
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.revoked_at IS NULL THEN
    RAISE EXCEPTION 'Client updates on verification_share_links may only set revoked_at'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_verification_share_links_column_guard
  BEFORE UPDATE ON public.verification_share_links
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_verification_share_links_update();

-- Prevent retargeting supervisor_assignments to another placement/org/intern on UPDATE
CREATE OR REPLACE FUNCTION public.guard_supervisor_assignments_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_setting('app.trusted_mutation', true) = 'true' THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
     OR NEW.placement_id IS DISTINCT FROM OLD.placement_id
     OR NEW.intern_user_id IS DISTINCT FROM OLD.intern_user_id
     OR NEW.supervisor_user_id IS DISTINCT FROM OLD.supervisor_user_id
     OR NEW.assigned_by IS DISTINCT FROM OLD.assigned_by
     OR NEW.assigned_at IS DISTINCT FROM OLD.assigned_at THEN
    RAISE EXCEPTION 'Cannot modify immutable binding columns on supervisor_assignments'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_supervisor_assignments_column_guard
  BEFORE UPDATE ON public.supervisor_assignments
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_supervisor_assignments_update();

-- Prevent retargeting accomplishment_comments onto another accomplishment on UPDATE
CREATE OR REPLACE FUNCTION public.guard_accomplishment_comments_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_setting('app.trusted_mutation', true) = 'true' THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.accomplishment_id IS DISTINCT FROM OLD.accomplishment_id
     OR NEW.author_id IS DISTINCT FROM OLD.author_id
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Cannot modify immutable ownership or target columns on accomplishment_comments'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_accomplishment_comments_column_guard
  BEFORE UPDATE ON public.accomplishment_comments
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_accomplishment_comments_update();

-- Auto-write audit_logs whenever an intern creates a Personal Mode self-adjustment
CREATE OR REPLACE FUNCTION public.audit_personal_adjustment_insert()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.actor_role = 'intern_self' THEN
    INSERT INTO public.audit_logs (
      actor_user_id,
      actor_label,
      organization_id,
      placement_id,
      entity_type,
      entity_id,
      action,
      after_state
    )
    VALUES (
      NEW.applied_by,
      'intern_self',
      NULL,
      NEW.placement_id,
      'attendance_adjustment',
      NEW.id,
      'personal_self_adjustment_created',
      jsonb_build_object(
        'business_date', NEW.business_date,
        'adjustment_type', NEW.adjustment_type,
        'reason', NEW.reason
      )
    );
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_attendance_adjustments_audit_personal
  AFTER INSERT ON public.attendance_adjustments
  FOR EACH ROW
  EXECUTE FUNCTION public.audit_personal_adjustment_insert();

-- =============================================================================
-- 4. Table RLS Policies (`TO authenticated`, cached `(select auth.uid())`)
-- =============================================================================

-- 4.1 profiles (own row ONLY; peers read strictly via get_peer_profiles RPC)
CREATE POLICY profiles_select_own ON public.profiles
  FOR SELECT TO authenticated
  USING (id = (SELECT auth.uid()));

CREATE POLICY profiles_update_own ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = (SELECT auth.uid()))
  WITH CHECK (id = (SELECT auth.uid()));

-- 4.2 organizations
CREATE POLICY organizations_select_member ON public.organizations
  FOR SELECT TO authenticated
  USING (private.is_org_member(id));

CREATE POLICY organizations_update_admin ON public.organizations
  FOR UPDATE TO authenticated
  USING (private.is_org_member(id, ARRAY['org_admin']))
  WITH CHECK (private.is_org_member(id, ARRAY['org_admin']));

-- 4.3 organization_members (mutations strictly via Edge Function)
CREATE POLICY org_members_select_scoped ON public.organization_members
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR private.is_org_member(organization_id, ARRAY['org_admin'])
    OR EXISTS (
      SELECT 1
      FROM public.supervisor_assignments sa
      WHERE sa.organization_id = organization_members.organization_id
        AND sa.intern_user_id = organization_members.user_id
        AND sa.supervisor_user_id = (SELECT auth.uid())
        AND sa.is_active = true
    )
  );

-- 4.4 organization_invitations
CREATE POLICY org_invitations_select_admin ON public.organization_invitations
  FOR SELECT TO authenticated
  USING (private.is_org_member(organization_id, ARRAY['org_admin']));

CREATE POLICY org_invitations_update_revoke ON public.organization_invitations
  FOR UPDATE TO authenticated
  USING (private.is_org_member(organization_id, ARRAY['org_admin']))
  WITH CHECK (private.is_org_member(organization_id, ARRAY['org_admin']) AND status = 'revoked');

-- 4.5 ojt_placements
CREATE POLICY ojt_placements_select_scoped ON public.ojt_placements
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR private.is_assigned_supervisor(id)
    OR private.is_org_admin_for_placement(id)
  );

CREATE POLICY ojt_placements_insert_personal ON public.ojt_placements
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND organization_id IS NULL
    AND linked_to_org_at IS NULL
    AND org_detached_at IS NULL
  );

CREATE POLICY ojt_placements_update_scoped ON public.ojt_placements
  FOR UPDATE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR private.is_org_admin_for_placement(id)
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    OR private.is_org_admin_for_placement(id)
  );

-- 4.6 work_schedules
CREATE POLICY work_schedules_select_scoped ON public.work_schedules
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.ojt_placements p
      WHERE p.id = work_schedules.placement_id
        AND (
          p.user_id = (SELECT auth.uid())
          OR private.is_assigned_supervisor(p.id)
          OR private.is_org_admin_for_placement(p.id)
        )
    )
  );

CREATE POLICY work_schedules_insert_scoped ON public.work_schedules
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.ojt_placements p
      WHERE p.id = work_schedules.placement_id
        AND p.status = 'active'
        AND p.org_detached_at IS NULL
        AND (
          (p.organization_id IS NULL AND p.user_id = (SELECT auth.uid()))
          OR (p.organization_id IS NOT NULL AND private.is_org_admin_for_placement(p.id))
        )
    )
  );

CREATE POLICY work_schedules_update_scoped ON public.work_schedules
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.ojt_placements p
      WHERE p.id = work_schedules.placement_id
        AND p.status = 'active'
        AND p.org_detached_at IS NULL
        AND (
          (p.organization_id IS NULL AND p.user_id = (SELECT auth.uid()))
          OR (p.organization_id IS NOT NULL AND private.is_org_admin_for_placement(p.id))
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.ojt_placements p
      WHERE p.id = work_schedules.placement_id
        AND p.status = 'active'
        AND p.org_detached_at IS NULL
        AND (
          (p.organization_id IS NULL AND p.user_id = (SELECT auth.uid()))
          OR (p.organization_id IS NOT NULL AND private.is_org_admin_for_placement(p.id))
        )
    )
  );

CREATE POLICY work_schedules_delete_scoped ON public.work_schedules
  FOR DELETE TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.ojt_placements p
      WHERE p.id = work_schedules.placement_id
        AND p.status = 'active'
        AND p.org_detached_at IS NULL
        AND (
          (p.organization_id IS NULL AND p.user_id = (SELECT auth.uid()))
          OR (p.organization_id IS NOT NULL AND private.is_org_admin_for_placement(p.id))
        )
    )
  );

-- 4.7 holidays
CREATE POLICY holidays_select_scoped ON public.holidays
  FOR SELECT TO authenticated
  USING (
    (organization_id IS NULL AND placement_id IS NULL)
    OR (organization_id IS NOT NULL AND private.is_org_member(organization_id))
    OR (
      placement_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM public.ojt_placements p
        WHERE p.id = holidays.placement_id AND p.user_id = (SELECT auth.uid())
      )
    )
  );

CREATE POLICY holidays_insert_scoped ON public.holidays
  FOR INSERT TO authenticated
  WITH CHECK (
    (
      placement_id IS NOT NULL
      AND organization_id IS NULL
      AND EXISTS (
        SELECT 1 FROM public.ojt_placements p
        WHERE p.id = holidays.placement_id AND p.user_id = (SELECT auth.uid())
      )
    )
    OR (
      organization_id IS NOT NULL
      AND placement_id IS NULL
      AND private.is_org_member(organization_id, ARRAY['org_admin'])
    )
  );

CREATE POLICY holidays_update_scoped ON public.holidays
  FOR UPDATE TO authenticated
  USING (
    (
      placement_id IS NOT NULL
      AND organization_id IS NULL
      AND EXISTS (
        SELECT 1 FROM public.ojt_placements p
        WHERE p.id = holidays.placement_id AND p.user_id = (SELECT auth.uid())
      )
    )
    OR (
      organization_id IS NOT NULL
      AND placement_id IS NULL
      AND private.is_org_member(organization_id, ARRAY['org_admin'])
    )
  )
  WITH CHECK (
    (
      placement_id IS NOT NULL
      AND organization_id IS NULL
      AND EXISTS (
        SELECT 1 FROM public.ojt_placements p
        WHERE p.id = holidays.placement_id AND p.user_id = (SELECT auth.uid())
      )
    )
    OR (
      organization_id IS NOT NULL
      AND placement_id IS NULL
      AND private.is_org_member(organization_id, ARRAY['org_admin'])
    )
  );

CREATE POLICY holidays_delete_scoped ON public.holidays
  FOR DELETE TO authenticated
  USING (
    (
      placement_id IS NOT NULL
      AND organization_id IS NULL
      AND EXISTS (
        SELECT 1 FROM public.ojt_placements p
        WHERE p.id = holidays.placement_id AND p.user_id = (SELECT auth.uid())
      )
    )
    OR (
      organization_id IS NOT NULL
      AND placement_id IS NULL
      AND private.is_org_member(organization_id, ARRAY['org_admin'])
    )
  );

-- 4.8 supervisor_assignments
CREATE POLICY supervisor_assignments_select_scoped ON public.supervisor_assignments
  FOR SELECT TO authenticated
  USING (
    supervisor_user_id = (SELECT auth.uid())
    OR intern_user_id = (SELECT auth.uid())
    OR private.is_org_member(organization_id, ARRAY['org_admin'])
  );

CREATE POLICY supervisor_assignments_insert_admin ON public.supervisor_assignments
  FOR INSERT TO authenticated
  WITH CHECK (
    private.is_org_member(organization_id, ARRAY['org_admin'])
    AND assigned_by = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.ojt_placements p
      WHERE p.id = supervisor_assignments.placement_id
        AND p.organization_id = supervisor_assignments.organization_id
        AND p.user_id = supervisor_assignments.intern_user_id
        AND p.org_detached_at IS NULL
    )
    AND EXISTS (
      SELECT 1
      FROM public.organization_members sm
      WHERE sm.organization_id = supervisor_assignments.organization_id
        AND sm.user_id = supervisor_assignments.supervisor_user_id
        AND sm.status = 'active'
        AND sm.role IN ('supervisor', 'org_admin')
    )
    AND EXISTS (
      SELECT 1
      FROM public.organization_members im
      WHERE im.organization_id = supervisor_assignments.organization_id
        AND im.user_id = supervisor_assignments.intern_user_id
        AND im.status = 'active'
    )
  );

CREATE POLICY supervisor_assignments_update_admin ON public.supervisor_assignments
  FOR UPDATE TO authenticated
  USING (private.is_org_member(organization_id, ARRAY['org_admin']))
  WITH CHECK (
    private.is_org_member(organization_id, ARRAY['org_admin'])
    AND EXISTS (
      SELECT 1
      FROM public.ojt_placements p
      WHERE p.id = supervisor_assignments.placement_id
        AND p.organization_id = supervisor_assignments.organization_id
        AND p.user_id = supervisor_assignments.intern_user_id
    )
  );

-- 4.9 qr_sessions
CREATE POLICY qr_sessions_select_scoped ON public.qr_sessions
  FOR SELECT TO authenticated
  USING (private.can_manage_org_qr(organization_id));

CREATE POLICY qr_sessions_update_revoke ON public.qr_sessions
  FOR UPDATE TO authenticated
  USING (private.can_manage_org_qr(organization_id))
  WITH CHECK (private.can_manage_org_qr(organization_id) AND is_active = false AND revoked_at IS NOT NULL);

-- 4.10 attendance_events (READ-ONLY for clients; INSERT strictly via Edge Functions; UPDATE/DELETE blocked)
CREATE POLICY attendance_events_select_scoped ON public.attendance_events
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.ojt_placements p
      WHERE p.id = attendance_events.placement_id
        AND (
          private.is_assigned_supervisor(p.id)
          OR private.is_org_admin_for_placement(p.id)
        )
        AND attendance_events.server_received_at <= COALESCE(p.org_detached_at, 'infinity'::timestamptz)
    )
  );

-- 4.11 correction_requests
CREATE POLICY correction_requests_select_scoped ON public.correction_requests
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR private.is_assigned_supervisor(placement_id)
    OR private.is_org_member(organization_id, ARRAY['org_admin'])
  );

CREATE POLICY correction_requests_insert_intern ON public.correction_requests
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND status = 'pending'
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
    AND private.is_org_member(organization_id, ARRAY['intern'])
    AND EXISTS (
      SELECT 1
      FROM public.ojt_placements p
      WHERE p.id = correction_requests.placement_id
        AND p.user_id = (SELECT auth.uid())
        AND p.organization_id = correction_requests.organization_id
        AND p.status = 'active'
        AND p.org_detached_at IS NULL
    )
  );

CREATE POLICY correction_requests_update_withdraw ON public.correction_requests
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()) AND status = 'pending')
  WITH CHECK (user_id = (SELECT auth.uid()) AND status = 'withdrawn');

-- 4.12 attendance_adjustments (Personal intern_self INSERT allowed; Org adjustments strictly via Edge Function)
CREATE POLICY attendance_adjustments_select_scoped ON public.attendance_adjustments
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.ojt_placements p
      WHERE p.id = attendance_adjustments.placement_id
        AND (
          private.is_assigned_supervisor(p.id)
          OR private.is_org_admin_for_placement(p.id)
        )
        AND attendance_adjustments.created_at <= COALESCE(p.org_detached_at, 'infinity'::timestamptz)
    )
  );

CREATE POLICY attendance_adjustments_insert_personal ON public.attendance_adjustments
  FOR INSERT TO authenticated
  WITH CHECK (
    applied_by = (SELECT auth.uid())
    AND user_id = (SELECT auth.uid())
    AND actor_role = 'intern_self'
    AND correction_request_id IS NULL
    AND EXISTS (
      SELECT 1
      FROM public.ojt_placements p
      WHERE p.id = attendance_adjustments.placement_id
        AND p.user_id = (SELECT auth.uid())
        AND p.organization_id IS NULL
        AND p.status = 'active'
    )
  );

-- 4.13 qr_scan_attempts (READ-ONLY for clients; writes via qr-validate-scan Edge Function)
CREATE POLICY qr_scan_attempts_select_scoped ON public.qr_scan_attempts
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (placement_id IS NOT NULL AND private.is_assigned_supervisor(placement_id))
    OR (organization_id IS NOT NULL AND private.is_org_member(organization_id, ARRAY['org_admin']))
  );

-- 4.14 supervisor_approvals (READ-ONLY for clients; writes via supervisor-review-action Edge Function)
CREATE POLICY supervisor_approvals_select_scoped ON public.supervisor_approvals
  FOR SELECT TO authenticated
  USING (
    intern_user_id = (SELECT auth.uid())
    OR private.is_assigned_supervisor(placement_id)
    OR private.is_org_member(organization_id, ARRAY['org_admin'])
  );

-- 4.15 audit_logs (READ-ONLY for clients; writes via Edge Functions & DB triggers)
CREATE POLICY audit_logs_select_scoped ON public.audit_logs
  FOR SELECT TO authenticated
  USING (
    (
      placement_id IS NOT NULL
      AND EXISTS (
        SELECT 1
        FROM public.ojt_placements p
        WHERE p.id = audit_logs.placement_id
          AND (
            p.user_id = (SELECT auth.uid())
            OR (
              (private.is_assigned_supervisor(p.id) OR private.is_org_admin_for_placement(p.id))
              AND audit_logs.created_at <= COALESCE(p.org_detached_at, 'infinity'::timestamptz)
            )
          )
      )
    )
    OR (
      organization_id IS NOT NULL
      AND placement_id IS NULL
      AND private.is_org_member(organization_id, ARRAY['org_admin'])
    )
  );

-- 4.16 daily_accomplishments (private by default; assigned supervisor reads ONLY when visibility = 'shareable')
CREATE POLICY daily_accomplishments_select_scoped ON public.daily_accomplishments
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (
      visibility = 'shareable'
      AND private.is_assigned_supervisor(placement_id)
    )
  );

CREATE POLICY daily_accomplishments_insert_own ON public.daily_accomplishments
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.ojt_placements p
      WHERE p.id = daily_accomplishments.placement_id
        AND p.user_id = (SELECT auth.uid())
        AND p.org_detached_at IS NULL
    )
  );

CREATE POLICY daily_accomplishments_update_own ON public.daily_accomplishments
  FOR UPDATE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.ojt_placements p
      WHERE p.id = daily_accomplishments.placement_id
        AND p.user_id = (SELECT auth.uid())
        AND p.org_detached_at IS NULL
    )
  )
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.ojt_placements p
      WHERE p.id = daily_accomplishments.placement_id
        AND p.user_id = (SELECT auth.uid())
        AND p.org_detached_at IS NULL
    )
  );

CREATE POLICY daily_accomplishments_delete_own ON public.daily_accomplishments
  FOR DELETE TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.ojt_placements p
      WHERE p.id = daily_accomplishments.placement_id
        AND p.org_detached_at IS NULL
    )
  );

-- 4.17 accomplishment_attachments
CREATE POLICY accomplishment_attachments_select_scoped ON public.accomplishment_attachments
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR EXISTS (
      SELECT 1
      FROM public.daily_accomplishments da
      WHERE da.id = accomplishment_attachments.accomplishment_id
        AND da.visibility = 'shareable'
        AND private.is_assigned_supervisor(da.placement_id)
    )
  );

CREATE POLICY accomplishment_attachments_insert_own ON public.accomplishment_attachments
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.daily_accomplishments da
      JOIN public.ojt_placements p ON p.id = da.placement_id
      WHERE da.id = accomplishment_attachments.accomplishment_id
        AND da.user_id = (SELECT auth.uid())
        AND p.org_detached_at IS NULL
    )
  );

CREATE POLICY accomplishment_attachments_delete_own ON public.accomplishment_attachments
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- 4.18 accomplishment_comments
CREATE POLICY accomplishment_comments_select_scoped ON public.accomplishment_comments
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.daily_accomplishments da
      WHERE da.id = accomplishment_comments.accomplishment_id
        AND (
          da.user_id = (SELECT auth.uid())
          OR (da.visibility = 'shareable' AND private.is_assigned_supervisor(da.placement_id))
        )
    )
  );

CREATE POLICY accomplishment_comments_insert_scoped ON public.accomplishment_comments
  FOR INSERT TO authenticated
  WITH CHECK (
    author_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1
      FROM public.daily_accomplishments da
      WHERE da.id = accomplishment_comments.accomplishment_id
        AND (
          da.user_id = (SELECT auth.uid())
          OR (da.visibility = 'shareable' AND private.is_assigned_supervisor(da.placement_id))
        )
    )
  );

CREATE POLICY accomplishment_comments_update_own ON public.accomplishment_comments
  FOR UPDATE TO authenticated
  USING (author_id = (SELECT auth.uid()))
  WITH CHECK (author_id = (SELECT auth.uid()));

CREATE POLICY accomplishment_comments_delete_own ON public.accomplishment_comments
  FOR DELETE TO authenticated
  USING (author_id = (SELECT auth.uid()));

-- 4.19 report_templates
CREATE POLICY report_templates_select_scoped ON public.report_templates
  FOR SELECT TO authenticated
  USING (
    is_system_default = true
    OR owner_user_id = (SELECT auth.uid())
    OR (organization_id IS NOT NULL AND private.is_org_member(organization_id))
  );

CREATE POLICY report_templates_insert_scoped ON public.report_templates
  FOR INSERT TO authenticated
  WITH CHECK (
    is_system_default = false
    AND (
      (owner_user_id = (SELECT auth.uid()) AND organization_id IS NULL)
      OR (
        organization_id IS NOT NULL
        AND owner_user_id IS NULL
        AND private.is_org_member(organization_id, ARRAY['org_admin'])
      )
    )
  );

CREATE POLICY report_templates_update_scoped ON public.report_templates
  FOR UPDATE TO authenticated
  USING (
    is_system_default = false
    AND (
      (owner_user_id = (SELECT auth.uid()) AND organization_id IS NULL)
      OR (
        organization_id IS NOT NULL
        AND owner_user_id IS NULL
        AND private.is_org_member(organization_id, ARRAY['org_admin'])
      )
    )
  )
  WITH CHECK (
    is_system_default = false
    AND (
      (owner_user_id = (SELECT auth.uid()) AND organization_id IS NULL)
      OR (
        organization_id IS NOT NULL
        AND owner_user_id IS NULL
        AND private.is_org_member(organization_id, ARRAY['org_admin'])
      )
    )
  );

CREATE POLICY report_templates_delete_scoped ON public.report_templates
  FOR DELETE TO authenticated
  USING (
    is_system_default = false
    AND (
      owner_user_id = (SELECT auth.uid())
      OR (organization_id IS NOT NULL AND private.is_org_member(organization_id, ARRAY['org_admin']))
    )
  );

-- 4.20 notifications
CREATE POLICY notifications_select_own ON public.notifications
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY notifications_update_own_read ON public.notifications
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY notifications_delete_own ON public.notifications
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- 4.21 push_subscriptions
CREATE POLICY push_subscriptions_select_own ON public.push_subscriptions
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY push_subscriptions_insert_own ON public.push_subscriptions
  FOR INSERT TO authenticated
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY push_subscriptions_update_own ON public.push_subscriptions
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY push_subscriptions_delete_own ON public.push_subscriptions
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- 4.22 verification_share_links (anon NEVER queries this table directly)
CREATE POLICY verification_share_links_select_own ON public.verification_share_links
  FOR SELECT TO authenticated
  USING (user_id = (SELECT auth.uid()));

CREATE POLICY verification_share_links_insert_own ON public.verification_share_links
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.ojt_placements p
      WHERE p.id = verification_share_links.placement_id
        AND p.user_id = (SELECT auth.uid())
    )
  );

CREATE POLICY verification_share_links_update_revoke ON public.verification_share_links
  FOR UPDATE TO authenticated
  USING (user_id = (SELECT auth.uid()))
  WITH CHECK (user_id = (SELECT auth.uid()) AND revoked_at IS NOT NULL);

CREATE POLICY verification_share_links_delete_own ON public.verification_share_links
  FOR DELETE TO authenticated
  USING (user_id = (SELECT auth.uid()));

-- =============================================================================
-- 5. Hardened Storage RLS Policies on storage.objects (`ojt-attachments`)
-- =============================================================================

CREATE POLICY ojt_attachments_insert_owner ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'ojt-attachments'
    AND name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+$'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND EXISTS (
      SELECT 1
      FROM public.daily_accomplishments da
      JOIN public.ojt_placements p ON p.id = da.placement_id
      WHERE da.id::text = (storage.foldername(name))[3]
        AND da.placement_id::text = (storage.foldername(name))[2]
        AND da.user_id = (SELECT auth.uid())
        AND p.user_id = (SELECT auth.uid())
        AND p.org_detached_at IS NULL
    )
  );

CREATE POLICY ojt_attachments_select_scoped ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'ojt-attachments'
    AND EXISTS (
      SELECT 1
      FROM public.accomplishment_attachments aa
      JOIN public.daily_accomplishments da ON da.id = aa.accomplishment_id
      WHERE aa.storage_path = storage.objects.name
        AND (
          aa.user_id = (SELECT auth.uid())
          OR (
            da.visibility = 'shareable'
            AND private.is_assigned_supervisor(da.placement_id)
          )
        )
    )
  );

CREATE POLICY ojt_attachments_update_owner ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'ojt-attachments'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND EXISTS (
      SELECT 1
      FROM public.daily_accomplishments da
      JOIN public.ojt_placements p ON p.id = da.placement_id
      WHERE da.id::text = (storage.foldername(name))[3]
        AND da.placement_id::text = (storage.foldername(name))[2]
        AND da.user_id = (SELECT auth.uid())
        AND p.user_id = (SELECT auth.uid())
        AND p.org_detached_at IS NULL
    )
  )
  WITH CHECK (
    bucket_id = 'ojt-attachments'
    AND name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[^/]+$'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
    AND EXISTS (
      SELECT 1
      FROM public.daily_accomplishments da
      JOIN public.ojt_placements p ON p.id = da.placement_id
      WHERE da.id::text = (storage.foldername(name))[3]
        AND da.placement_id::text = (storage.foldername(name))[2]
        AND da.user_id = (SELECT auth.uid())
        AND p.user_id = (SELECT auth.uid())
        AND p.org_detached_at IS NULL
    )
  );

CREATE POLICY ojt_attachments_delete_owner ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'ojt-attachments'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
  );

-- =============================================================================
-- 6. Column-Safe Peer Profiles & Self-Reminder Notification RPCs
-- =============================================================================

CREATE OR REPLACE FUNCTION public.get_peer_profiles(p_org_id uuid)
RETURNS TABLE (
  id uuid,
  full_name text,
  avatar_url text,
  email text,
  school_name text,
  course_program text,
  student_id_number text,
  peer_relationship text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_is_admin boolean;
  v_is_supervisor boolean;
BEGIN
  IF v_uid IS NULL OR NOT private.is_org_member(p_org_id) THEN
    RETURN;
  END IF;

  v_is_admin := private.is_org_member(p_org_id, ARRAY['org_admin']);
  v_is_supervisor := private.is_org_member(p_org_id, ARRAY['supervisor']);

  IF v_is_admin THEN
    RETURN QUERY
    SELECT DISTINCT
      pr.id,
      pr.full_name,
      pr.avatar_url,
      pr.email,
      pr.school_name,
      pr.course_program,
      pr.student_id_number,
      om.role AS peer_relationship
    FROM public.organization_members om
    JOIN public.profiles pr ON pr.id = om.user_id
    WHERE om.organization_id = p_org_id
      AND om.status = 'active';
    RETURN;
  END IF;

  IF v_is_supervisor THEN
    RETURN QUERY
    SELECT DISTINCT
      pr.id,
      pr.full_name,
      pr.avatar_url,
      pr.email,
      pr.school_name,
      pr.course_program,
      pr.student_id_number,
      'assigned_intern'::text AS peer_relationship
    FROM public.supervisor_assignments sa
    JOIN public.ojt_placements p
      ON p.id = sa.placement_id
     AND p.organization_id = p_org_id
     AND p.user_id = sa.intern_user_id
    JOIN public.organization_members om
      ON om.organization_id = p_org_id
     AND om.user_id = sa.intern_user_id
     AND om.status = 'active'
    JOIN public.profiles pr ON pr.id = sa.intern_user_id
    WHERE sa.organization_id = p_org_id
      AND sa.supervisor_user_id = v_uid
      AND sa.is_active = true;
    RETURN;
  END IF;

  -- Intern viewing assigned supervisor(s): minimal columns only (zero email/school/prefs leak)
  RETURN QUERY
  SELECT DISTINCT
    pr.id,
    pr.full_name,
    pr.avatar_url,
    NULL::text AS email,
    NULL::text AS school_name,
    NULL::text AS course_program,
    NULL::text AS student_id_number,
    'assigned_supervisor'::text AS peer_relationship
  FROM public.supervisor_assignments sa
  JOIN public.ojt_placements p
    ON p.id = sa.placement_id
   AND p.organization_id = p_org_id
   AND p.user_id = v_uid
  JOIN public.organization_members sm
    ON sm.organization_id = p_org_id
   AND sm.user_id = sa.supervisor_user_id
   AND sm.status = 'active'
   AND sm.role IN ('supervisor', 'org_admin')
  JOIN public.profiles pr ON pr.id = sa.supervisor_user_id
  WHERE sa.organization_id = p_org_id
    AND sa.intern_user_id = v_uid
    AND sa.is_active = true;
END;
$$;

REVOKE ALL ON FUNCTION public.get_peer_profiles(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_peer_profiles(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.create_self_reminder_notification(
  p_type text,
  p_title text,
  p_body text DEFAULT '',
  p_action_url text DEFAULT NULL,
  p_metadata jsonb DEFAULT '{}'::jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  IF p_type NOT IN ('shift_reminder', 'missing_timeout', 'journal_reminder', 'milestone_reached') THEN
    RAISE EXCEPTION 'Unsupported self-reminder notification type: %', p_type USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.notifications (user_id, organization_id, type, title, body, action_url, metadata)
  VALUES (v_uid, NULL, p_type, p_title, COALESCE(p_body, ''), p_action_url, COALESCE(p_metadata, '{}'::jsonb))
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.create_self_reminder_notification(text, text, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_self_reminder_notification(text, text, text, text, jsonb) TO authenticated;
