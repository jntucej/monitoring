-- Migration: 20281231000001_attendance_period_column.sql
-- Add period_no to attendance_records so faculty can export per-period CSV.
-- Idempotent: safe to re-run.

BEGIN;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'attendance_records' AND column_name = 'period_no'
  ) THEN
    ALTER TABLE public.attendance_records ADD COLUMN period_no INT;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes WHERE tablename = 'attendance_records' AND indexname = 'idx_attendance_records_period'
  ) THEN
    CREATE INDEX idx_attendance_records_period
      ON public.attendance_records (class_id, period_no, date);
  END IF;
END
$$;

COMMIT;
