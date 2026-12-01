-- C176: dedicated affiliate database only. NOT APPLIED to production.
-- Stop on first error, no bootstrap, no data mutation, no calls to worker.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='15s';
DO $guard$
begin
  if (select prosrc from pg_proc where oid='public.vonix_affiliate_claim_mail(uuid)'::regprocedure) is distinct from $expected_body$
begin
  update public.vonix_affiliate_mail_outbox
     set status = 'incerto'
   where status = 'processando'
     and created_at <= now() - interval '20 hours'
     and last_attempt_at < now() - interval '10 minutes';

  update public.vonix_affiliate_mail_outbox
     set status = case when uncertain then 'incerto' else 'falhou' end
   where status = 'pendente'
     and (attempts >= 5 or created_at <= now() - interval '20 hours');

  return query
  with candidate as (
    select m.id
      from public.vonix_affiliate_mail_outbox m
     where (p_application_id is null or m.application_id = p_application_id)
       and m.attempts < 5
       and m.created_at > now() - interval '20 hours'
       and (
         (m.status = 'pendente' and m.next_attempt_at <= now())
         or (m.status = 'processando' and m.last_attempt_at < now() - interval '10 minutes')
       )
     order by m.created_at
     limit 1
     for update skip locked
  ), claimed as (
    update public.vonix_affiliate_mail_outbox m
       set status = 'processando', attempts = m.attempts + 1, last_attempt_at = now()
      from candidate
     where m.id = candidate.id
     returning m.id, m.application_id, m.decision, m.attempts
  )
  select c.id, c.application_id, c.decision, a.email, c.attempts
  from claimed c
  join public.vonix_affiliate_applications a on a.id = c.application_id;
end;
$expected_body$ then raise exception 'Unexpected current definition; abort'; end if;
  if not exists (select 1 from pg_proc p where p.oid='public.vonix_affiliate_claim_mail(uuid)'::regprocedure and not p.prosecdef and p.proconfig = ARRAY['search_path=""']) then raise exception 'Unexpected function security configuration'; end if;
  if not has_function_privilege('service_role','public.vonix_affiliate_claim_mail(uuid)','EXECUTE') or has_function_privilege('anon','public.vonix_affiliate_claim_mail(uuid)','EXECUTE') or has_function_privilege('authenticated','public.vonix_affiliate_claim_mail(uuid)','EXECUTE') then raise exception 'Unexpected function privileges'; end if;
end;
$guard$;

CREATE OR REPLACE FUNCTION public.vonix_affiliate_claim_mail(p_application_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(mail_id uuid, application_id uuid, decision text, recipient text, attempt integer)
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  update public.vonix_affiliate_mail_outbox
     set status = 'incerto', uncertain = true
   where status = 'processando'
     and (attempts >= 5 or created_at <= now() - interval '20 hours')
     and last_attempt_at < now() - interval '10 minutes';

  update public.vonix_affiliate_mail_outbox
     set status = case when uncertain then 'incerto' else 'falhou' end
   where status = 'pendente'
     and (attempts >= 5 or created_at <= now() - interval '20 hours');

  return query
  with candidate as (
    select m.id
      from public.vonix_affiliate_mail_outbox m
     where (p_application_id is null or m.application_id = p_application_id)
       and m.attempts < 5
       and m.created_at > now() - interval '20 hours'
       and (
         (m.status = 'pendente' and m.next_attempt_at <= now())
         or (m.status = 'processando' and m.last_attempt_at < now() - interval '10 minutes')
       )
     order by m.created_at
     limit 1
     for update skip locked
  ), claimed as (
    update public.vonix_affiliate_mail_outbox m
       set status = 'processando', attempts = m.attempts + 1, last_attempt_at = now(),
           uncertain = m.uncertain or m.status = 'processando'
      from candidate
     where m.id = candidate.id
     returning m.id, m.application_id, m.decision, m.attempts
  )
  select c.id, c.application_id, c.decision, a.email, c.attempts
  from claimed c
  join public.vonix_affiliate_applications a on a.id = c.application_id;
end;
$function$;
DO $guard$
begin
  if (select prosrc from pg_proc where oid='public.vonix_affiliate_claim_mail(uuid)'::regprocedure) is distinct from $expected_body$
begin
  update public.vonix_affiliate_mail_outbox
     set status = 'incerto', uncertain = true
   where status = 'processando'
     and (attempts >= 5 or created_at <= now() - interval '20 hours')
     and last_attempt_at < now() - interval '10 minutes';

  update public.vonix_affiliate_mail_outbox
     set status = case when uncertain then 'incerto' else 'falhou' end
   where status = 'pendente'
     and (attempts >= 5 or created_at <= now() - interval '20 hours');

  return query
  with candidate as (
    select m.id
      from public.vonix_affiliate_mail_outbox m
     where (p_application_id is null or m.application_id = p_application_id)
       and m.attempts < 5
       and m.created_at > now() - interval '20 hours'
       and (
         (m.status = 'pendente' and m.next_attempt_at <= now())
         or (m.status = 'processando' and m.last_attempt_at < now() - interval '10 minutes')
       )
     order by m.created_at
     limit 1
     for update skip locked
  ), claimed as (
    update public.vonix_affiliate_mail_outbox m
       set status = 'processando', attempts = m.attempts + 1, last_attempt_at = now(),
           uncertain = m.uncertain or m.status = 'processando'
      from candidate
     where m.id = candidate.id
     returning m.id, m.application_id, m.decision, m.attempts
  )
  select c.id, c.application_id, c.decision, a.email, c.attempts
  from claimed c
  join public.vonix_affiliate_applications a on a.id = c.application_id;
end;
$expected_body$ then raise exception 'Updated body mismatch; abort'; end if;
  if not exists (select 1 from pg_proc p where p.oid='public.vonix_affiliate_claim_mail(uuid)'::regprocedure and not p.prosecdef and p.proconfig = ARRAY['search_path=""']) then raise exception 'Unexpected function security configuration'; end if;
  if not has_function_privilege('service_role','public.vonix_affiliate_claim_mail(uuid)','EXECUTE') or has_function_privilege('anon','public.vonix_affiliate_claim_mail(uuid)','EXECUTE') or has_function_privilege('authenticated','public.vonix_affiliate_claim_mail(uuid)','EXECUTE') then raise exception 'Unexpected function privileges'; end if;
end;
$guard$;

COMMIT;
