-- Migration 003: QR Sessions, Zero-Grant QR Secrets, Immutable Attendance Ledger, Corrections, Approvals & Audit Logs

CREATE TABLE IF NOT EXISTS public.qr_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  label text NOT NULL CHECK (char_length(trim(label)) >= 1),
  mode text NOT NULL DEFAULT 'rotating_kiosk' CHECK (mode IN ('rotating_kiosk', 'shift_window')),
  rotation_seconds int NOT NULL DEFAULT 45 CHECK (rotation_seconds BETWEEN 30 AND 1800),
  allowed_actions text[] NOT NULL DEFAULT '{time_in,break_in,break_out,time_out}',
  starts_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_qr_sessions_window CHECK (expires_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_qr_sessions_org_active
  ON public.qr_sessions (organization_id, is_active, expires_at DESC);

-- Strictly isolated HMAC secrets (ZERO grants to PUBLIC, anon, or authenticated)
CREATE TABLE IF NOT EXISTS app_secrets.qr_session_secrets (
  qr_session_id uuid PRIMARY KEY REFERENCES public.qr_sessions(id) ON DELETE CASCADE,
  hmac_secret bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON TABLE app_secrets.qr_session_secrets FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON TABLE app_secrets.qr_session_secrets TO service_role;

-- Append-only raw attendance ledger
CREATE TABLE IF NOT EXISTS public.attendance_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_event_id uuid NOT NULL UNIQUE,
  placement_id uuid NOT NULL REFERENCES public.ojt_placements(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  event_type text NOT NULL CHECK (event_type IN ('time_in', 'break_in', 'break_out', 'time_out')),
  capture_method text NOT NULL CHECK (capture_method IN ('manual', 'qr_kiosk', 'qr_window', 'offline_manual')),
  client_recorded_at timestamptz NOT NULL,
  server_received_at timestamptz NOT NULL DEFAULT now(),
  captured_local_date date NOT NULL,
  is_offline_captured boolean NOT NULL DEFAULT false,
  sync_drift_seconds int NOT NULL DEFAULT 0,
  anomaly_flags text[] NOT NULL DEFAULT '{}',
  qr_session_id uuid REFERENCES public.qr_sessions(id) ON DELETE SET NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_attendance_events_placement_date
  ON public.attendance_events (placement_id, captured_local_date DESC, server_received_at ASC);

CREATE INDEX IF NOT EXISTS idx_attendance_events_user_received
  ON public.attendance_events (user_id, server_received_at DESC);

CREATE TRIGGER trg_attendance_events_immutable
  BEFORE UPDATE OR DELETE ON public.attendance_events
  FOR EACH ROW
  EXECUTE FUNCTION public.reject_immutable_mutation();

-- Organization-mode formal correction workflow
CREATE TABLE IF NOT EXISTS public.correction_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  placement_id uuid NOT NULL REFERENCES public.ojt_placements(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  business_date date NOT NULL,
  target_event_id uuid REFERENCES public.attendance_events(id) ON DELETE RESTRICT,
  requested_type text NOT NULL CHECK (
    requested_type IN ('add_missing_event', 'override_timestamp', 'void_duplicate_event', 'override_break_minutes')
  ),
  requested_payload jsonb NOT NULL,
  reason text NOT NULL CHECK (char_length(trim(reason)) >= 10),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'withdrawn')),
  reviewed_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
  review_comment text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_correction_reject_comment CHECK (
    status <> 'rejected' OR char_length(trim(COALESCE(review_comment, ''))) >= 3
  )
);

CREATE INDEX IF NOT EXISTS idx_correction_requests_org_status
  ON public.correction_requests (organization_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_correction_requests_placement_status
  ON public.correction_requests (placement_id, status);

CREATE TRIGGER trg_correction_requests_touch_updated_at
  BEFORE UPDATE ON public.correction_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

-- Append-only audited adjustments layered cleanly over raw attendance_events
CREATE TABLE IF NOT EXISTS public.attendance_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  placement_id uuid NOT NULL REFERENCES public.ojt_placements(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  business_date date NOT NULL,
  target_event_id uuid REFERENCES public.attendance_events(id) ON DELETE RESTRICT,
  correction_request_id uuid REFERENCES public.correction_requests(id) ON DELETE SET NULL,
  adjustment_type text NOT NULL CHECK (
    adjustment_type IN ('add_missing_event', 'override_timestamp', 'void_duplicate_event', 'override_break_minutes')
  ),
  effective_event_type text CHECK (
    effective_event_type IS NULL OR effective_event_type IN ('time_in', 'break_in', 'break_out', 'time_out')
  ),
  adjusted_timestamp timestamptz,
  minutes_delta int CHECK (minutes_delta IS NULL OR minutes_delta >= 0),
  reason text NOT NULL CHECK (char_length(trim(reason)) >= 10),
  applied_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  actor_role text NOT NULL CHECK (actor_role IN ('intern_self', 'supervisor', 'org_admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_attendance_adjustments_placement_date
  ON public.attendance_adjustments (placement_id, business_date, created_at ASC);

CREATE TRIGGER trg_attendance_adjustments_immutable
  BEFORE UPDATE OR DELETE ON public.attendance_adjustments
  FOR EACH ROW
  EXECUTE FUNCTION public.reject_immutable_mutation();

-- Append-only QR scan attempts (preview + commit rate limiting & atomic replay protection)
CREATE TABLE IF NOT EXISTS public.qr_scan_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  qr_session_id uuid REFERENCES public.qr_sessions(id) ON DELETE SET NULL,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  placement_id uuid REFERENCES public.ojt_placements(id) ON DELETE SET NULL,
  window_slot bigint,
  nonce_hash text NOT NULL,
  resolved_action text CHECK (
    resolved_action IS NULL OR resolved_action IN ('time_in', 'break_in', 'break_out', 'time_out')
  ),
  outcome text NOT NULL CHECK (
    outcome IN (
      'preview',
      'accepted',
      'expired',
      'invalid_signature',
      'replay_blocked',
      'not_member',
      'no_active_placement',
      'rate_limited',
      'invalid_sequence',
      'session_revoked'
    )
  ),
  attendance_event_id uuid REFERENCES public.attendance_events(id) ON DELETE SET NULL,
  ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_qr_scan_rotating_replay
  ON public.qr_scan_attempts (qr_session_id, placement_id, window_slot, resolved_action)
  WHERE outcome = 'accepted' AND window_slot > 0;

CREATE INDEX IF NOT EXISTS idx_qr_scan_attempts_user_rate
  ON public.qr_scan_attempts (user_id, created_at DESC);

-- Append-only supervisor approvals
CREATE TABLE IF NOT EXISTS public.supervisor_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  placement_id uuid NOT NULL REFERENCES public.ojt_placements(id) ON DELETE CASCADE,
  intern_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  supervisor_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  scope_type text NOT NULL CHECK (scope_type IN ('day', 'week')),
  period_start date NOT NULL,
  period_end date NOT NULL CHECK (period_end >= period_start),
  decision text NOT NULL CHECK (decision IN ('approved', 'flagged')),
  comment text,
  snapshot_minutes int NOT NULL CHECK (snapshot_minutes >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_supervisor_approvals_flag_comment CHECK (
    decision <> 'flagged' OR char_length(trim(COALESCE(comment, ''))) >= 3
  )
);

CREATE INDEX IF NOT EXISTS idx_supervisor_approvals_placement_period
  ON public.supervisor_approvals (placement_id, period_start, period_end, created_at DESC);

CREATE TRIGGER trg_supervisor_approvals_immutable
  BEFORE UPDATE OR DELETE ON public.supervisor_approvals
  FOR EACH ROW
  EXECUTE FUNCTION public.reject_immutable_mutation();

-- Append-only tamper-evident audit trail
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_label text NOT NULL,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  placement_id uuid REFERENCES public.ojt_placements(id) ON DELETE SET NULL,
  entity_type text NOT NULL,
  entity_id uuid,
  action text NOT NULL,
  before_state jsonb,
  after_state jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_placement_created
  ON public.audit_logs (placement_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_org_created
  ON public.audit_logs (organization_id, created_at DESC)
  WHERE organization_id IS NOT NULL;

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW
  EXECUTE FUNCTION public.reject_immutable_mutation();
