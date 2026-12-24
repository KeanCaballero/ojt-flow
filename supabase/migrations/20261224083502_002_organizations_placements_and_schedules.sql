-- Migration 002: Organizations, Memberships, Invitations, Placements, Work Schedules, Holidays & Supervisor Assignments

CREATE TABLE IF NOT EXISTS public.organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(trim(name)) >= 1),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  industry text,
  address text,
  default_timezone text NOT NULL DEFAULT 'Asia/Manila',
  settings jsonb NOT NULL DEFAULT '{"review_cadence":"weekly","qr_rotation_seconds":45,"allow_supervisor_qr":true,"retention_days":365,"default_schedule":{"work_days":[1,2,3,4,5],"scheduled_start_time":"08:00:00","scheduled_end_time":"17:00:00","is_overnight":false,"break_policy":"auto_deduct_fallback","default_break_minutes":60,"auto_break_threshold_minutes":300,"late_grace_minutes":0,"count_overtime":false,"max_creditable_minutes_per_day":480,"rounding_minutes":1}}'::jsonb,
  created_by uuid NOT NULL REFERENCES public.profiles(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_organizations_touch_updated_at
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.organization_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  role text NOT NULL CHECK (role IN ('org_admin', 'supervisor', 'intern')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'left', 'removed')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  left_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_org_members_active
  ON public.organization_members (organization_id, user_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_org_members_user_status
  ON public.organization_members (user_id, status);

CREATE TRIGGER trg_org_members_touch_updated_at
  BEFORE UPDATE ON public.organization_members
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.organization_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  email text,
  invited_role text NOT NULL CHECK (invited_role IN ('org_admin', 'supervisor', 'intern')),
  token_hash text NOT NULL UNIQUE,
  invited_by uuid NOT NULL REFERENCES public.profiles(id),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'revoked', 'expired')),
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_org_invitations_org_status
  ON public.organization_invitations (organization_id, status);

CREATE TABLE IF NOT EXISTS public.ojt_placements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE SET NULL,
  linked_to_org_at timestamptz,
  org_detached_at timestamptz,
  title text NOT NULL DEFAULT 'OJT Intern' CHECK (char_length(trim(title)) >= 1),
  company_name text NOT NULL CHECK (char_length(trim(company_name)) >= 1),
  company_address text,
  department text,
  supervisor_name text,
  supervisor_email text,
  supervisor_title text,
  required_hours numeric(6,2) NOT NULL CHECK (required_hours > 0 AND required_hours <= 5000),
  start_date date NOT NULL,
  expected_end_date date CHECK (expected_end_date IS NULL OR expected_end_date >= start_date),
  timezone text NOT NULL DEFAULT 'Asia/Manila',
  include_pre_org_in_approved boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'archived')),
  is_primary boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ojt_placements_user_status
  ON public.ojt_placements (user_id, status);

CREATE UNIQUE INDEX IF NOT EXISTS uq_ojt_placements_user_primary
  ON public.ojt_placements (user_id)
  WHERE is_primary = true;

CREATE UNIQUE INDEX IF NOT EXISTS uq_ojt_placements_user_org_active
  ON public.ojt_placements (user_id, organization_id)
  WHERE organization_id IS NOT NULL AND status = 'active';

CREATE INDEX IF NOT EXISTS idx_ojt_placements_org
  ON public.ojt_placements (organization_id)
  WHERE organization_id IS NOT NULL;

CREATE TRIGGER trg_ojt_placements_touch_updated_at
  BEFORE UPDATE ON public.ojt_placements
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.work_schedules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  placement_id uuid NOT NULL REFERENCES public.ojt_placements(id) ON DELETE CASCADE,
  effective_from date NOT NULL,
  effective_to date CHECK (effective_to IS NULL OR effective_to >= effective_from),
  work_days smallint[] NOT NULL DEFAULT '{1,2,3,4,5}' CHECK (array_length(work_days, 1) >= 1),
  scheduled_start_time time NOT NULL DEFAULT '08:00:00',
  scheduled_end_time time NOT NULL DEFAULT '17:00:00',
  is_overnight boolean NOT NULL DEFAULT false,
  break_policy text NOT NULL DEFAULT 'auto_deduct_fallback'
    CHECK (break_policy IN ('auto_deduct_fallback', 'explicit_only', 'fixed_always')),
  default_break_minutes int NOT NULL DEFAULT 60
    CHECK (default_break_minutes >= 0 AND default_break_minutes <= 240),
  auto_break_threshold_minutes int NOT NULL DEFAULT 300
    CHECK (auto_break_threshold_minutes >= 0),
  late_grace_minutes int NOT NULL DEFAULT 0
    CHECK (late_grace_minutes >= 0 AND late_grace_minutes <= 120),
  count_overtime boolean NOT NULL DEFAULT false,
  max_creditable_minutes_per_day int
    CHECK (max_creditable_minutes_per_day IS NULL OR max_creditable_minutes_per_day > 0),
  rounding_minutes int NOT NULL DEFAULT 1 CHECK (rounding_minutes IN (1, 5, 10, 15)),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_work_schedules_placement_effective
  ON public.work_schedules (placement_id, effective_from DESC);

CREATE TRIGGER trg_work_schedules_touch_updated_at
  BEFORE UPDATE ON public.work_schedules
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  placement_id uuid REFERENCES public.ojt_placements(id) ON DELETE CASCADE,
  holiday_date date NOT NULL,
  name text NOT NULL CHECK (char_length(trim(name)) >= 1),
  holiday_type text NOT NULL CHECK (holiday_type IN ('regular', 'special_non_working', 'company', 'school')),
  country_code text NOT NULL DEFAULT 'PH',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_holidays_scope_date
  ON public.holidays (country_code, holiday_date);

CREATE UNIQUE INDEX IF NOT EXISTS uq_holidays_global_country_date_name
  ON public.holidays (country_code, holiday_date, name)
  WHERE organization_id IS NULL AND placement_id IS NULL;

CREATE TABLE IF NOT EXISTS public.supervisor_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  supervisor_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  placement_id uuid NOT NULL REFERENCES public.ojt_placements(id) ON DELETE CASCADE,
  intern_user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  assigned_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  is_primary boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  unassigned_at timestamptz
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_supervisor_assignments_active
  ON public.supervisor_assignments (supervisor_user_id, placement_id)
  WHERE is_active = true;

CREATE UNIQUE INDEX IF NOT EXISTS uq_supervisor_assignments_primary
  ON public.supervisor_assignments (placement_id)
  WHERE is_primary = true AND is_active = true;
