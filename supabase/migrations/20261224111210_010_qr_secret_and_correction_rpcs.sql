-- Migration 010: Service-role-only helpers for app_secrets QR HMAC keys & trusted correction request review

CREATE OR REPLACE FUNCTION public.service_store_qr_secret(
  p_session_id uuid,
  p_secret_hex text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO app_secrets.qr_session_secrets (qr_session_id, hmac_secret)
  VALUES (p_session_id, decode(p_secret_hex, 'hex'));
END;
$$;

CREATE OR REPLACE FUNCTION public.service_get_qr_secret_hex(
  p_session_id uuid
)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT encode(hmac_secret, 'hex')
  FROM app_secrets.qr_session_secrets
  WHERE qr_session_id = p_session_id;
$$;

CREATE OR REPLACE FUNCTION public.service_review_correction_request(
  p_request_id uuid,
  p_status text,
  p_reviewer_id uuid,
  p_comment text
)
RETURNS public.correction_requests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_row public.correction_requests;
BEGIN
  IF p_status NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid review status: %', p_status USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.trusted_mutation', 'true', true);

  UPDATE public.correction_requests
  SET
    status = p_status,
    reviewed_by = p_reviewer_id,
    review_comment = p_comment,
    reviewed_at = now()
  WHERE id = p_request_id
    AND status = 'pending'
  RETURNING * INTO v_row;

  IF v_row.id IS NULL THEN
    RAISE EXCEPTION 'Pending correction request not found' USING ERRCODE = '22023';
  END IF;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION public.service_store_qr_secret(uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.service_get_qr_secret_hex(uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.service_review_correction_request(uuid, text, uuid, text) FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.service_store_qr_secret(uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.service_get_qr_secret_hex(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.service_review_correction_request(uuid, text, uuid, text) TO service_role;
