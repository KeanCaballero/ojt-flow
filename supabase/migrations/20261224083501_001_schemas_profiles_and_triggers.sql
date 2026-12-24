-- Migration 001: Schemas (`private`, `app_secrets`), `public.profiles`, and core trigger helpers

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Isolated helper schema (NOT exposed to PostgREST; USAGE granted to authenticated for RLS predicate execution)
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- Zero-grant secret schema (strictly service_role ONLY; never exposed to PostgREST)
CREATE SCHEMA IF NOT EXISTS app_secrets;
REVOKE ALL ON SCHEMA app_secrets FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA app_secrets TO service_role;

-- Generic updated_at maintenance trigger
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- Immutability guard for append-only audit/attendance tables
CREATE OR REPLACE FUNCTION public.reject_immutable_mutation()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' AND current_setting('app.allow_erasure', true) = 'true' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'Table %.% is append-only and immutable (operation: %)', TG_TABLE_SCHEMA, TG_TABLE_NAME, TG_OP
    USING ERRCODE = '42501';
END;
$$;

-- Decoupled user profiles (id initialized to auth.users.id; auth_user_id uses ON DELETE SET NULL for tombstoned org compliance)
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY,
  auth_user_id uuid UNIQUE REFERENCES auth.users(id) ON DELETE SET NULL,
  full_name text NOT NULL CHECK (char_length(trim(full_name)) >= 1),
  email text NOT NULL,
  avatar_url text,
  timezone text NOT NULL DEFAULT 'Asia/Manila',
  theme_preference text NOT NULL DEFAULT 'system' CHECK (theme_preference IN ('light', 'dark', 'system')),
  school_name text,
  course_program text,
  student_id_number text,
  notification_prefs jsonb NOT NULL DEFAULT '{}'::jsonb,
  privacy_accepted_at timestamptz,
  deleted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TRIGGER trg_profiles_touch_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.touch_updated_at();

-- Provision profile on auth.users signup; stamps privacy_accepted_at when explicit consent was submitted
-- NOTE: raw_user_meta_data is NEVER used for authorization or roles.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_full_name text;
  v_privacy_accepted boolean;
BEGIN
  v_full_name := NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'full_name', '')), '');
  IF v_full_name IS NULL THEN
    v_full_name := COALESCE(NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''), 'Intern');
  END IF;

  v_privacy_accepted := LOWER(COALESCE(NEW.raw_user_meta_data->>'privacy_accepted', '')) IN ('true', 't', '1');

  INSERT INTO public.profiles (
    id,
    auth_user_id,
    full_name,
    email,
    avatar_url,
    timezone,
    privacy_accepted_at
  )
  VALUES (
    NEW.id,
    NEW.id,
    v_full_name,
    COALESCE(NEW.email, ''),
    NULLIF(trim(COALESCE(NEW.raw_user_meta_data->>'avatar_url', '')), ''),
    'Asia/Manila',
    CASE WHEN v_privacy_accepted THEN now() ELSE NULL END
  )
  ON CONFLICT (id) DO NOTHING;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Sync verified auth.users.email changes into public.profiles automatically
CREATE OR REPLACE FUNCTION public.sync_profile_email_from_auth()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.email IS DISTINCT FROM OLD.email AND NEW.email IS NOT NULL THEN
    PERFORM set_config('app.trusted_mutation', 'true', true);
    UPDATE public.profiles
    SET email = NEW.email, updated_at = now()
    WHERE auth_user_id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_email_updated ON auth.users;
CREATE TRIGGER on_auth_user_email_updated
  AFTER UPDATE OF email ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_profile_email_from_auth();
