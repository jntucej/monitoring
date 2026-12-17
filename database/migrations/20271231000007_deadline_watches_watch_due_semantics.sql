-- 20271231000007_deadline_watches_watch_due_semantics.sql
--
-- Fix the chk_watch_due CHECK constraint on deadline_watches so that the
-- sweep's UPDATE ... SET status='BREACHED' succeeds on every OPEN watch
-- whose due_at has passed — including rows where due_at <= created_at
-- (zero-lead-time and pre-dated seed cases, which the original `>` forbade).
--
-- Intended business semantics:
--   A watch is valid when:
--     status = 'OPEN'                  (an active watch may be at or before
--                                        its due time — it is still OPEN)
--     OR due_at >= created_at          (a non-OPEN watch was created with
--                                        a due time not in the past relative
--                                        to its creation — a sane record)
--
-- The sweep flips OPEN -> BREACHED when due_at < NOW(). After the flip,
-- status = 'BREACHED', so the constraint reduces to `due_at >= created_at`
-- for the updated row. The original `due_at > created_at` was too strict:
-- any watch seeded at the exact due timestamp (due_at = created_at, the
-- common case for "due right now") could never transition to BREACHED.
--
-- Relaxing `>` to `>=` means:
--   - Same-instant OPEN seeds remain valid in OPEN (no change).
--   - The sweep's OPEN -> BREACHED flip succeeds for due_at >= created_at.
--   - A genuinely pre-dated seed (due_at < created_at, status=BREACHED at
--     insert) still fails — which is the correct behavior, since a watch
--     that is already overdue at creation is a data error.
--
-- The one production row with due_at < created_at (12449cd8, CURFEW_RETURN,
-- due_at = created_at - 1h) still cannot be flipped by the sweep after
-- this fix. It must be resolved by a data fix (mark RESOLVED/CANCELLED),
-- not by weakening the constraint further.

BEGIN;

ALTER TABLE public.deadline_watches
  DROP CONSTRAINT IF EXISTS chk_watch_due;

ALTER TABLE public.deadline_watches
  ADD CONSTRAINT chk_watch_due CHECK (
    (due_at >= created_at) OR (status = 'OPEN')
  );

COMMIT;
