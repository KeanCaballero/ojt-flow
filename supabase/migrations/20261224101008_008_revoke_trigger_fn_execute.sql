-- Migration 008: Revoke unnecessary EXECUTE grants on SECURITY DEFINER trigger functions

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sync_profile_email_from_auth() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.audit_personal_adjustment_insert() FROM PUBLIC, anon, authenticated;
