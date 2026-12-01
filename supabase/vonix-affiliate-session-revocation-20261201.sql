-- R25: additive durable session revocation, source-controlled proposal.
-- Apply only after inspecting the target schema and matching the deployed contract.
-- Intentionally no IF NOT EXISTS / CREATE OR REPLACE: an existing divergent object
-- must stop the transaction instead of silently replacing production security.
BEGIN;
CREATE TABLE public.vonix_affiliate_session_revocations (
  fingerprint text PRIMARY KEY CHECK (fingerprint ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  CONSTRAINT vonix_affiliate_session_revocation_expiry CHECK (expires_at > revoked_at)
);
ALTER TABLE public.vonix_affiliate_session_revocations ENABLE ROW LEVEL SECURITY;
CREATE INDEX vonix_affiliate_session_revocations_expiry_idx
  ON public.vonix_affiliate_session_revocations(expires_at);
REVOKE ALL ON TABLE public.vonix_affiliate_session_revocations FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT, INSERT ON TABLE public.vonix_affiliate_session_revocations TO service_role;

CREATE FUNCTION public.vonix_affiliate_session_not_revoked(
  p_fingerprint text, p_expires_at timestamptz
) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $fn$
BEGIN
  IF p_fingerprint IS NULL OR p_fingerprint !~ '^[a-f0-9]{64}$'
    OR p_expires_at IS NULL OR NOT isfinite(p_expires_at)
    OR p_expires_at <= statement_timestamp()
    OR p_expires_at > statement_timestamp() + interval '2 hours 5 seconds'
  THEN RETURN false; END IF;
  RETURN NOT EXISTS (
    SELECT 1 FROM public.vonix_affiliate_session_revocations r
      WHERE r.fingerprint = p_fingerprint
  );
END;
$fn$;

CREATE FUNCTION public.vonix_affiliate_revoke_session(
  p_fingerprint text, p_expires_at timestamptz
) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=''
AS $fn$
BEGIN
  IF p_fingerprint IS NULL OR p_fingerprint !~ '^[a-f0-9]{64}$'
    OR p_expires_at IS NULL OR NOT isfinite(p_expires_at)
    OR p_expires_at <= statement_timestamp()
    OR p_expires_at > statement_timestamp() + interval '2 hours 5 seconds'
  THEN RETURN false; END IF;
  INSERT INTO public.vonix_affiliate_session_revocations(fingerprint, expires_at)
    VALUES (p_fingerprint, p_expires_at)
    ON CONFLICT (fingerprint) DO NOTHING;
  -- Identical retry is success; a conflicting expiry never overwrites a denial.
  RETURN EXISTS (
    SELECT 1 FROM public.vonix_affiliate_session_revocations r
      WHERE r.fingerprint = p_fingerprint AND r.expires_at = p_expires_at
  );
END;
$fn$;
REVOKE ALL ON FUNCTION public.vonix_affiliate_session_not_revoked(text,timestamptz)
  FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.vonix_affiliate_revoke_session(text,timestamptz)
  FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.vonix_affiliate_session_not_revoked(text,timestamptz) TO service_role;
GRANT EXECUTE ON FUNCTION public.vonix_affiliate_revoke_session(text,timestamptz) TO service_role;
-- Expired rows may be pruned by the database owner during authorized maintenance.
-- The app role cannot delete a live revocation or mutate its expiry.
COMMIT;
