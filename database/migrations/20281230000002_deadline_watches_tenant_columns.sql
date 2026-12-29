-- ============================================================================
-- Migration: 20281230000002_deadline_watches_tenant_columns
-- Purpose: repair the deadline_watches contract split (audit finding INTG-02).
--          The live table (20270131000056) has no tenant_id / assigned_role
--          columns and its watch_type CHECK excludes 'LATE_CHECKIN', yet two
--          producers write those shapes:
--            - worker/autonomous-orchestrator.js (LATE_CHECKIN seeding,
--              also omitted the NOT NULL entity_type column)
--            - src/lib/presence/silence-ticker.ts (SELECTs tenant_id /
--              assigned_role; its `.catch(()=>[])` swallowed the SQL error,
--              so the sweep silently no-op'd forever)
--          The kernel outbox path (src/lib/kernel/outbox.ts) was already
--          adapted to the live shape. This migration extends the live table
--          so all three producers agree; it is additive and idempotent.
-- ============================================================================

BEGIN;

-- Nullable: pre-existing rows keep NULL (the ticker's predicate treats
-- NULL as "the default tenant" — see the companion code fix).
ALTER TABLE public.deadline_watches
  ADD COLUMN IF NOT EXISTS tenant_id     TEXT,
  ADD COLUMN IF NOT EXISTS assigned_role TEXT;

ALTER TABLE public.deadline_watches
  ALTER COLUMN tenant_id DROP NOT NULL;

ALTER TABLE public.deadline_watches
  ALTER COLUMN assigned_role DROP NOT NULL;

-- Extend the watch_type CHECK with LATE_CHECKIN (late-check-in / bunking
-- detection seeded by the orchestrator on first GATE_IN of the day).
DO $$
BEGIN
  ALTER TABLE public.deadline_watches
    DROP CONSTRAINT deadline_watches_watch_type_check;
EXCEPTION WHEN undefined_object THEN
  RAISE NOTICE 'deadline_watches_watch_type_check absent — skipped';
END $$;

ALTER TABLE public.deadline_watches
  ADD CONSTRAINT deadline_watches_watch_type_check
  CHECK (watch_type IN ('CURFEW_RETURN', 'SLA_ESCALATION', 'SEMESTER_TRANSITION', 'CIRCULAR_EXPIRY', 'PASS_EXPIRY', 'LATE_CHECKIN'));

CREATE INDEX IF NOT EXISTS idx_deadline_watches_open_sweep
  ON public.deadline_watches (status, due_at)
  WHERE status = 'OPEN';

COMMIT;
