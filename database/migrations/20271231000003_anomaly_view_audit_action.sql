-- 20271231000003_anomaly_view_audit_action.sql
-- Phase 5: audit-logging of incident-queue access. Widen the
-- audit_logs_action_known CHECK so 'ANOMALY_VIEWED' inserts succeed.
-- Idempotent: only adds the value if missing from the constraint.
DO $$
DECLARE
  extra_actions TEXT[] := ARRAY['ANOMALY_VIEWED'];
  cdef TEXT;
  lit  TEXT;
  extra TEXT;
  newdef TEXT;
BEGIN
  lit := '''';
  SELECT pg_get_constraintdef(c.oid) INTO cdef
    FROM pg_constraint c JOIN pg_class t ON t.oid = c.conrelid
   WHERE t.relname = 'audit_logs' AND c.conname = 'audit_logs_action_known' AND c.contype = 'c';

  IF cdef IS NULL THEN
    ALTER TABLE public.audit_logs ADD CONSTRAINT audit_logs_action_known CHECK (
      action = ANY (ARRAY['ANOMALY_VIEWED']::character varying));
    RETURN;
  END IF;

  SELECT string_agg(lit || a || lit || '::character varying', ', ') INTO extra
    FROM unnest(extra_actions) a
   WHERE position(lit || a || lit || '::character varying' IN cdef) = 0;
  IF extra IS NULL THEN RETURN; END IF;

  newdef := replace(cdef, 'ARRAY[', 'ARRAY[' || extra || ',');
  IF newdef = cdef THEN RETURN; END IF;
  EXECUTE 'ALTER TABLE public.audit_logs DROP CONSTRAINT audit_logs_action_known';
  EXECUTE 'ALTER TABLE public.audit_logs ADD CONSTRAINT audit_logs_action_known ' || newdef;
END
$$;
