-- Disposable PostgreSQL only. Run after revocation, cooldown and operator-intake migrations.
-- Everything is rolled back; no user records, credentials or actual sessions.
BEGIN;
DO $qa$
BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.vonix_affiliate_session_revocations'::regclass)
    THEN RAISE EXCEPTION 'revocation RLS disabled'; END IF;
  IF has_function_privilege('anon','public.vonix_affiliate_session_not_revoked(text,timestamptz)','EXECUTE')
    OR has_function_privilege('authenticated','public.vonix_affiliate_revoke_session(text,timestamptz)','EXECUTE')
    OR has_table_privilege('anon','public.vonix_affiliate_session_revocations','SELECT')
    OR has_table_privilege('authenticated','public.vonix_affiliate_session_revocations','SELECT')
    OR has_table_privilege('service_role','public.vonix_affiliate_session_revocations','DELETE')
    OR has_table_privilege('service_role','public.vonix_affiliate_session_revocations','UPDATE')
    THEN RAISE EXCEPTION 'revocation permission regression'; END IF;
END;
$qa$;
SET LOCAL ROLE service_role;
DO $qa$
DECLARE
  k text := repeat('a',64);
  fresh text := repeat('b',64);
  cooldown text := repeat('c',64);
  expiration timestamptz := statement_timestamp()+interval '1 hour';
BEGIN
  IF public.vonix_affiliate_session_not_revoked(k, expiration) IS DISTINCT FROM true
    THEN RAISE EXCEPTION 'new session denied'; END IF;
  IF public.vonix_affiliate_revoke_session(k, expiration) IS DISTINCT FROM true
    THEN RAISE EXCEPTION 'revocation not confirmed'; END IF;
  IF public.vonix_affiliate_session_not_revoked(k, expiration) IS DISTINCT FROM false
    THEN RAISE EXCEPTION 'revoked session accepted'; END IF;
  IF public.vonix_affiliate_revoke_session(k, expiration) IS DISTINCT FROM true
    OR public.vonix_affiliate_revoke_session(k, expiration+interval '1 minute') IS DISTINCT FROM false
    OR public.vonix_affiliate_session_not_revoked(k, expiration+interval '1 minute') IS DISTINCT FROM false
    THEN RAISE EXCEPTION 'idempotency or immutable expiry regression'; END IF;
  IF public.vonix_affiliate_session_not_revoked(fresh, expiration) IS DISTINCT FROM true
    OR public.vonix_affiliate_session_not_revoked('bad', expiration) IS DISTINCT FROM false
    OR public.vonix_affiliate_session_not_revoked(fresh, NULL) IS DISTINCT FROM false
    OR public.vonix_affiliate_session_not_revoked(fresh, 'infinity') IS DISTINCT FROM false
    OR public.vonix_affiliate_session_not_revoked(fresh, statement_timestamp()-interval '1 second') IS DISTINCT FROM false
    OR public.vonix_affiliate_session_not_revoked(fresh, statement_timestamp()+interval '3 hours') IS DISTINCT FROM false
    THEN RAISE EXCEPTION 'invalid or independent session regression'; END IF;
  IF public.vonix_affiliate_consume_auth_mail_cooldown(cooldown) IS DISTINCT FROM true
    THEN RAISE EXCEPTION 'first cooldown rejected'; END IF;
  IF public.vonix_affiliate_consume_auth_mail_cooldown(cooldown) IS DISTINCT FROM false
    THEN RAISE EXCEPTION 'cooldown duplicate accepted'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.vonix_affiliate_operator_intake WHERE singleton AND NOT enabled AND owner_acknowledged_at IS NULL)
    OR has_table_privilege('service_role','public.vonix_affiliate_operator_intake','UPDATE')
    THEN RAISE EXCEPTION 'default intake is not closed'; END IF;
END;
$qa$;
RESET ROLE;
ROLLBACK;
SELECT 'R25 session revocation, cooldown, and closed intake: PASS';
