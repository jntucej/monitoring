-- Migration: 20281231000002_class_attendance_periods.sql
-- Per-period, per-student class register for the class-rep attendance flow.
--
-- Why a new table (not a wider attendance_records):
--   * attendance_records is keyed one row per person per DAY (dedupe_key =
--     personId-YYYY-MM-DD) and is used by the clock-in / faculty-day flow.
--     A class has several periods per day, so per-period facts need their own
--     key. Reusing attendance_records would clobber the day-level invariant.
--   * Per-period facts need note + recorded_by + confirmed_by (CR marks that
--     may need faculty confirmation). Adding those to attendance_records would
--     touch every existing read path.
--
-- Confirmation policy (enforced in the service, not the DB):
--   * Faculty / HOD / admin / principal / vice-principal / sysadmin marks are
--     auto-confirmed (confirmed_by = recorder).
--   * A class-rep (CR) marking their OWN represented class is auto-confirmed
--     (posted directly, no faculty step).
--   * An in-charge rep (ICR) or a rep marking a class they do not represent
--     produces a PENDING row (confirmed_by IS NULL) that a faculty / HOD
--     must confirm via POST /api/classes/[id]/attendance/confirm.
--
-- Idempotent: safe to re-run.

BEGIN;

CREATE TABLE IF NOT EXISTS public.class_attendance_periods (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  class_id       UUID NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL,
  period_no      INT  NOT NULL CHECK (period_no >= 1),
  person_id      UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status         TEXT NOT NULL CHECK (status IN ('present','absent','late','excused')),
  note           TEXT,
  source         TEXT NOT NULL CHECK (source IN ('faculty','cr')),
  recorded_by    UUID NOT NULL REFERENCES public.users(id),
  confirmed_by   UUID REFERENCES public.users(id),
  confirmed_at   TIMESTAMPTZ,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (class_id, attendance_date, period_no, person_id)
);

CREATE INDEX IF NOT EXISTS idx_cap_class_date
  ON public.class_attendance_periods (class_id, attendance_date, period_no);
CREATE INDEX IF NOT EXISTS idx_cap_person_date
  ON public.class_attendance_periods (person_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_cap_pending
  ON public.class_attendance_periods (class_id, attendance_date)
  WHERE confirmed_by IS NULL;

CREATE OR REPLACE FUNCTION public.handle_class_attendance_periods_updated()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_class_attendance_periods_updated ON public.class_attendance_periods;
CREATE TRIGGER trg_class_attendance_periods_updated
  BEFORE UPDATE ON public.class_attendance_periods
  FOR EACH ROW EXECUTE FUNCTION public.handle_class_attendance_periods_updated();

ALTER TABLE public.class_attendance_periods ENABLE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'class_attendance_periods'
      AND policyname = 'cap_service_all'
  ) THEN
    CREATE POLICY cap_service_all ON public.class_attendance_periods
      FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
END $$;

COMMIT;
