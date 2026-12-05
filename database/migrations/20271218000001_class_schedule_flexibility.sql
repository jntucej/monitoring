-- 20271218000001_class_schedule_flexibility.sql
--
-- Adds start_time / end_time / status to public.classes so faculty can
-- adjust the time window of a class or mark it cancelled.
--
--   start_time  — first period of the class on a given day
--   end_time    — last period of the class on a given day
--   status      — 'active' | 'cancelled'
--
-- The `class_periods` table (created in a prior migration) already stores
-- the per-period schedule; these columns are a quick-edit overlay on top of
-- the weekly timetable so faculty can reschedule or cancel without touching
-- the full timetable.

ALTER TABLE public.classes
  ADD COLUMN IF NOT EXISTS start_time TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS end_time   TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS status     TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'cancelled'));
