-- 20271231000005_gate_app_read_set_select_phase5.sql
-- Owner-of-record addendum for the gate_app RLS read set (P1-7): the HOD OS
-- and governance tables introduced after 20270101000013 had their RLS enabled
-- with user-scoped policies only, so gate_app (NOBYPASSRLS) sees ZERO rows —
-- silent-zero-row risk. This migration registers the missing SELECT policies.
--
-- Additive and idempotent: guarded by to_regclass, re-replay is safe, and it
-- never touches or regresses any existing policy. It is the canonical owner
-- for these 8 tables; do not add ad-hoc SELECT policies elsewhere.

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'hod_bos_iqac_logs',
    'hod_course_offerings',
    'hod_course_registrations',
    'hod_leave_nominations',
    'hod_project_committees',
    'hod_quorum_proposals',
    'hod_result_analysis',
    'routed_governance_tickets'
  ]
  LOOP
    IF to_regclass('public.' || t) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', t || '_gate_app_select', t);
      EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO gate_app USING (true)', t || '_gate_app_select', t);
    END IF;
  END LOOP;
END $$;
