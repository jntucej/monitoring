-- 20271230000015_new_audit_actions.sql
-- Widen the audit_logs_action_known CHECK with the warden-leave, HOD-schedule
-- and duty-checkin actions so the kernels can log them. Idempotent: the DO
-- block only inserts the values that are missing from the constraint.

DO $$
DECLARE
  extra_actions TEXT[] := ARRAY[
    'LEAVE_WARDEN_APPROVED',
    'LEAVE_WARDEN_REJECTED',
    'CLASS_SCHEDULE_REWRITTEN',
    'DUTY_CHECKED_IN',
    'DUTY_CHECKED_OUT',
    'HOD_LEAVE_ALERT_TOGGLED',
    'HOD_ALERT_PREF_UPDATED'
  ];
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
    -- Fresh DB (constraint not yet created): add a constraint carrying
    -- only the new actions. The canonical owner-of-record migration
    -- (20271207000004) replays later and widens it.
    EXECUTE 'ALTER TABLE public.audit_logs ADD CONSTRAINT audit_logs_action_known CHECK (
      action = ANY (ARRAY[' ||
      quote_literal(array_to_string(extra_actions, ', ')) ||
      ']::character varying))';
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
