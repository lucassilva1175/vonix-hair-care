-- Read-only catalog preflight/postflight. No application rows or credential values.
-- Evaluate the result in the explicitly identified dedicated database only.
-- A ready-to-apply result does not authorize migration or prove a backup.
WITH facts AS (
 SELECT
   to_regclass('public.vonix_affiliate_applications') IS NOT NULL AS applications_present,
   to_regclass('public.vonix_affiliate_admin_invites') IS NOT NULL AS invites_present,
   to_regclass('public.vonix_affiliate_operator_intake') IS NOT NULL AS intake_present,
   coalesce((SELECT rolbypassrls FROM pg_roles WHERE rolname='service_role'),false) AS service_role_bypasses_rls,
   to_regclass('public.vonix_affiliate_session_revocations') AS revocations,
   to_regprocedure('public.vonix_affiliate_session_not_revoked(text,timestamptz)') AS lookup_rpc,
   to_regprocedure('public.vonix_affiliate_revoke_session(text,timestamptz)') AS revoke_rpc
), details AS (
 SELECT *,
   coalesce((SELECT relrowsecurity FROM pg_class WHERE oid=revocations),false) AS rls_enabled,
   CASE WHEN revocations IS NULL THEN false ELSE
     has_table_privilege('service_role',revocations,'SELECT') AND
     has_table_privilege('service_role',revocations,'INSERT') AND
     NOT has_table_privilege('service_role',revocations,'UPDATE') AND
     NOT has_table_privilege('service_role',revocations,'DELETE') AND
     NOT has_table_privilege('anon',revocations,'SELECT,INSERT,UPDATE,DELETE') AND
     NOT has_table_privilege('authenticated',revocations,'SELECT,INSERT,UPDATE,DELETE')
   END AS table_grants_valid,
   CASE WHEN lookup_rpc IS NULL OR revoke_rpc IS NULL THEN false ELSE
     has_function_privilege('service_role',lookup_rpc,'EXECUTE') AND
     has_function_privilege('service_role',revoke_rpc,'EXECUTE') AND
     NOT has_function_privilege('anon',lookup_rpc,'EXECUTE') AND
     NOT has_function_privilege('anon',revoke_rpc,'EXECUTE') AND
     NOT has_function_privilege('authenticated',lookup_rpc,'EXECUTE') AND
     NOT has_function_privilege('authenticated',revoke_rpc,'EXECUTE') AND
     (SELECT count(*)=2 FROM pg_proc WHERE oid IN (lookup_rpc,revoke_rpc)
       AND NOT prosecdef AND prorettype='boolean'::regtype AND proconfig=ARRAY['search_path=""'])
   END AS rpc_grants_valid,
   (SELECT count(*)=0 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      WHERE n.nspname='public' AND p.proname IN ('vonix_affiliate_session_not_revoked','vonix_affiliate_revoke_session')
        AND p.oid IS DISTINCT FROM lookup_rpc AND p.oid IS DISTINCT FROM revoke_rpc) AS no_unexpected_overloads
 FROM facts
)
SELECT CASE
 WHEN NOT (applications_present AND invites_present AND intake_present AND service_role_bypasses_rls AND no_unexpected_overloads)
   THEN 'BLOCKED_BASELINE_OR_OVERLOAD'
 WHEN revocations IS NULL AND lookup_rpc IS NULL AND revoke_rpc IS NULL
   THEN 'ABSENT_REQUIRES_APPROVAL_AND_BACKUP'
 WHEN revocations IS NOT NULL AND lookup_rpc IS NOT NULL AND revoke_rpc IS NOT NULL
   AND rls_enabled AND table_grants_valid AND rpc_grants_valid
   THEN 'PRESENT_CATALOG_ONLY_VERIFY_EXACT_DEFINITIONS_AND_AUTH'
 ELSE 'BLOCKED_PARTIAL_OR_PERMISSION_DRIFT'
 END AS result,
 applications_present,invites_present,intake_present,service_role_bypasses_rls,
 revocations IS NOT NULL AS revocation_table_present,
 lookup_rpc IS NOT NULL AS lookup_rpc_present,
 revoke_rpc IS NOT NULL AS revoke_rpc_present,
 rls_enabled,table_grants_valid,rpc_grants_valid,no_unexpected_overloads
FROM details;
