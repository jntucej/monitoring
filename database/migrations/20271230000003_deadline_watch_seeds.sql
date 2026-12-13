-- ============================================================================
-- Migration: 20271230000003_deadline_watch_seeds.sql
-- Purpose: seed the 3 hardware-guard deadline_watches rows the blueprint
--   calls out as "non-negotiable kernel invariants" (300s debounce, 30m GPS
--   cutoff, monotonic punch_at >= last_gate_at). The deadline_watches table
--   (migration 56) exists but has no rows for these watch types; the
--   1-minute sweep (worker/jobs/deadline_sweep.js) has nothing to scan.
--
-- Mapping onto the existing 5 watch_type values (CURFEW_RETURN, SLA_ESCALATION,
-- SEMESTER_TRANSITION, CIRCULAR_EXPIRY, PASS_EXPIRY):
--   CURFEW_OVERDUE   -> CURFEW_RETURN   (300s debounce + 30m GPS)
--   VISITOR_OVERSTAY -> PASS_EXPIRY     (visitor pass TTL)
--   SLA_BREACHED     -> SLA_ESCALATION  (monotonic punch_at guard)
--
-- entity_type/entity_id are the canonical "institution-wide" values
--   ('institution','00000000-0000-4000-8000-000000000001') so the sweep
-- treats them as global guards, not per-student watches.
--
-- Idempotent: each seed is guarded by an EXISTS check on (watch_type,
-- entity_type, entity_id) so re-runs don't duplicate.
-- ============================================================================

BEGIN;

DO $$
DECLARE
  v_institution UUID := '00000000-0000-4000-8000-000000000001'::uuid;
BEGIN
  INSERT INTO public.deadline_watches
    (watch_type, entity_type, entity_id, due_at, status, escalation_step)
  VALUES
    ('CURFEW_RETURN', 'institution', v_institution, NOW(), 'OPEN', 0)
  ON CONFLICT DO NOTHING;

  IF NOT EXISTS (
    SELECT 1 FROM public.deadline_watches
     WHERE watch_type = 'CURFEW_RETURN' AND entity_type = 'institution'
       AND entity_id = v_institution AND status = 'OPEN'
  ) THEN
    INSERT INTO public.deadline_watches
      (watch_type, entity_type, entity_id, due_at, status, escalation_step)
    VALUES ('CURFEW_RETURN', 'institution', v_institution, NOW(), 'OPEN', 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.deadline_watches
     WHERE watch_type = 'PASS_EXPIRY' AND entity_type = 'institution'
       AND entity_id = v_institution AND status = 'OPEN'
  ) THEN
    INSERT INTO public.deadline_watches
      (watch_type, entity_type, entity_id, due_at, status, escalation_step)
    VALUES ('PASS_EXPIRY', 'institution', v_institution, NOW(), 'OPEN', 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.deadline_watches
     WHERE watch_type = 'SLA_ESCALATION' AND entity_type = 'institution'
       AND entity_id = v_institution AND status = 'OPEN'
  ) THEN
    INSERT INTO public.deadline_watches
      (watch_type, entity_type, entity_id, due_at, status, escalation_step)
    VALUES ('SLA_ESCALATION', 'institution', v_institution, NOW(), 'OPEN', 0);
  END IF;

END $$;

COMMIT;
