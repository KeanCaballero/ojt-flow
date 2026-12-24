-- Migration 004: Accomplishment Journal, Attachments, Comments, Report Templates, Notifications, Push, Share Links & Private Storage Bucket

CREATE TABLE IF NOT EXISTS public.daily_accomplishments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_entry_id uuid NOT NULL UNIQUE,
  placement_id uuid NOT NULL REFERENCES public.ojt_placements(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  entry_date date NOT NULL,
  tasks_performed text NOT NULL DEFAULT '',
  projects_handled text[] NOT NULL DEFAULT '{}',
  skills_learned text[] NOT NULL DEFAULT '{}',
  technologies_used text[] NOT NULL DEFAULT '{}',
  problems_encountered text NOT NULL DEFAULT '',
  solutions_taken text NOT NULL DEFAULT '',
  daily_reflections text NOT NULL DEFAULT '',
  visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'shareable')),
  shared_at timestamptz,
  version int NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT uq_daily_accomplishments_placement_date UNIQUE (placement_id, entry_date)
);

CREATE INDEX IF NOT EXISTS idx_daily_accomplishments_placement_date
  ON public.daily_accomplishments (placement_id, entry_date DESC);

CREATE INDEX IF NOT EXISTS idx_daily_accomplishments_user_date
  ON public.daily_accomplishments (user_id, entry_date DESC);

-- Optimistic concurrency guard for offline multi-device journal conflict resolution
CREATE OR REPLACE FUNCTION public.guard_daily_accomplishment_version()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF current_setting('app.trusted_mutation', true) IS DISTINCT FROM 'true' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.placement_id IS DISTINCT FROM OLD.placement_id
       OR NEW.entry_date IS DISTINCT FROM OLD.entry_date
       OR NEW.client_entry_id IS DISTINCT FROM OLD.client_entry_id
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Cannot mutate immutable ownership or identity columns on daily_accomplishments'
        USING ERRCODE = '42501';
    END IF;

    IF NEW.version IS DISTINCT FROM (OLD.version + 1) THEN
      RAISE EXCEPTION 'version_conflict: expected version %, received %', OLD.version + 1, NEW.version
        USING ERRCODE = '40001';
    END IF;
  END IF;

  IF NEW.visibility = 'shareable' AND OLD.visibility = 'private' THEN
    NEW.shared_at := COALESCE(NEW.shared_at, now());
  ELSIF NEW.visibility = 'private' THEN
    NEW.shared_at := NULL;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_daily_accomplishments_version_guard
  BEFORE UPDATE ON public.daily_accomplishments
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_daily_accomplishment_version();

CREATE TABLE IF NOT EXISTS public.accomplishment_attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  accomplishment_id uuid NOT NULL REFERENCES public.daily_accomplishments(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  storage_bucket text NOT NULL DEFAULT 'ojt-attachments' CHECK (storage_bucket = 'ojt-attachments'),
  storage_path text NOT NULL UNIQUE,
  file_name text NOT NULL CHECK (char_length(trim(file_name)) >= 1),
  mime_type text NOT NULL CHECK (mime_type IN ('image/webp', 'image/jpeg', 'image/png', 'application/pdf')),
  file_size_bytes int NOT NULL CHECK (file_size_bytes > 0 AND file_size_bytes <= 2097152),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_accomplishment_attachments_entry
  ON public.accomplishment_attachments (accomplishment_id);

CREATE OR REPLACE FUNCTION public.enforce_max_accomplishment_attachments()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_count int;
BEGIN
  SELECT count(*) INTO v_count
  FROM public.accomplishment_attachments
  WHERE accomplishment_id = NEW.accomplishment_id;

  IF v_count >= 3 THEN
    RAISE EXCEPTION 'Maximum of 3 attachments per accomplishment entry exceeded'
      USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_accomplishment_attachments_max_three
  BEFORE INSERT ON public.accomplishment_attachments
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_max_accomplishment_attachments();

CREATE TABLE IF NOT EXISTS public.accomplishment_comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  accomplishment_id uuid NOT NULL REFERENCES public.daily_accomplishments(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(trim(body)) >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_accomplishment_comments_entry
  ON public.accomplishment_comments (accomplishment_id, created_at ASC);

CREATE TRIGGER trg_accomplishment_comments_touch_updated_at
  BEFORE UPDATE ON public.accomplishment_comments
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.report_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  is_system_default boolean NOT NULL DEFAULT false,
  name text NOT NULL CHECK (char_length(trim(name)) >= 1),
  report_type text NOT NULL CHECK (
    report_type IN ('dtr_csc48', 'dtr_standard', 'weekly_accomplishment', 'monthly_summary')
  ),
  config jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_report_templates_exclusive_owner CHECK (
    (is_system_default = true AND owner_user_id IS NULL AND organization_id IS NULL)
    OR (is_system_default = false AND owner_user_id IS NOT NULL AND organization_id IS NULL)
    OR (is_system_default = false AND owner_user_id IS NULL AND organization_id IS NOT NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_report_templates_owner
  ON public.report_templates (owner_user_id)
  WHERE owner_user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_report_templates_org
  ON public.report_templates (organization_id)
  WHERE organization_id IS NOT NULL;

CREATE TRIGGER trg_report_templates_touch_updated_at
  BEFORE UPDATE ON public.report_templates
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL CHECK (char_length(trim(title)) >= 1),
  body text NOT NULL DEFAULT '',
  action_url text,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON public.notifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications (user_id)
  WHERE read_at IS NULL;

CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user_active
  ON public.push_subscriptions (user_id)
  WHERE is_active = true;

CREATE TABLE IF NOT EXISTS public.verification_share_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  placement_id uuid NOT NULL REFERENCES public.ojt_placements(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  label text NOT NULL CHECK (char_length(trim(label)) >= 1),
  period_start date NOT NULL,
  period_end date NOT NULL CHECK (period_end >= period_start),
  include_shared_journal boolean NOT NULL DEFAULT false,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  view_count int NOT NULL DEFAULT 0 CHECK (view_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_verification_share_links_user
  ON public.verification_share_links (user_id, created_at DESC);

-- Private Supabase Storage bucket for compressed journal attachments (<= 2 MB)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'ojt-attachments',
  'ojt-attachments',
  false,
  2097152,
  ARRAY['image/webp', 'image/jpeg', 'image/png', 'application/pdf']
)
ON CONFLICT (id) DO NOTHING;
