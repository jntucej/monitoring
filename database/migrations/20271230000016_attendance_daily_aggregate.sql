-- 20271230000016_attendance_daily_aggregate.sql
--
-- PRODUCER for attendance_daily (per-class, per-day rollup).
--
-- Previously attendance_daily had no writer: faculty mark flows wrote
-- attendance_records directly, so the per-class/day aggregate that
-- /api/hod/attendance-sessions and the HOD attendance drill-downs read from
-- was always empty. This adds:
--
--   1. A trigger function that re-upserts the owning (class, date) row after
--      any INSERT/UPDATE/DELETE on attendance_records.
--   2. A BEFORE/AFTER trigger wired to attendance_records.
--   3. A manual backfill function + a backfill over the last 30 days so
--      existing attendance_records populate attendance_daily on first run.
--
-- Idempotent: trigger replaced, function replaced, backfill only touches the
-- window passed to it.

BEGIN;

-- Recompute one (class, date) rollup from the live attendance_records.
CREATE OR REPLACE FUNCTION public.recompute_attendance_daily(p_class_id uuid, p_date date)
RETURNS void AS $$
DECLARE
  v_present int;
  v_absent  int;
  v_late    int;
  v_enrolled int;
BEGIN
  SELECT
    COUNT(*) FILTER (WHERE LOWER(ar.status) = 'present'),
    COUNT(*) FILTER (WHERE LOWER(ar.status) = 'absent'),
    COUNT(*) FILTER (WHERE LOWER(ar.status) IN ('late','delayed'))
    INTO v_present, v_absent, v_late
    FROM public.attendance_records ar
    WHERE ar.class_id = p_class_id AND ar.date = p_date;

  SELECT COUNT(*) INTO v_enrolled
    FROM public.student_details sd
    WHERE sd.department_id = (SELECT c.department_id FROM public.classes c WHERE c.id = p_class_id)
      AND sd.year = (SELECT c.year FROM public.classes c WHERE c.id = p_class_id)
      AND sd.section = (SELECT c.section FROM public.classes c WHERE c.id = p_class_id);

  INSERT INTO public.attendance_daily (class_id, date, enrolled, present, absent, late)
    VALUES (p_class_id, p_date, v_enrolled, v_present, v_absent, v_late)
    ON CONFLICT (class_id, date) DO UPDATE
      SET enrolled = EXCLUDED.enrolled,
          present  = EXCLUDED.present,
          absent   = EXCLUDED.absent,
          late     = EXCLUDED.late,
          excused  = attendance_daily.excused,
          updated_at = now();
END
$$ LANGUAGE plpgsql VOLATILE;

-- Trigger: recompute the owning class+day after any change to a record.
CREATE OR REPLACE FUNCTION public.trg_attendance_records_recompute()
RETURNS trigger AS $$
BEGIN
  IF NEW.class_id IS NOT NULL THEN
    PERFORM public.recompute_attendance_daily(NEW.class_id, NEW.date);
  END IF;
  IF TG_OP IN ('UPDATE','DELETE') AND OLD.class_id IS NOT NULL THEN
    PERFORM public.recompute_attendance_daily(OLD.class_id, OLD.date);
  END IF;
  RETURN NULL;
END
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_attendance_records_recompute ON public.attendance_records;
CREATE TRIGGER trg_attendance_records_recompute
  AFTER INSERT OR UPDATE OR DELETE ON public.attendance_records
  FOR EACH ROW EXECUTE FUNCTION public.trg_attendance_records_recompute();

-- Manual backfill for a window.
CREATE OR REPLACE FUNCTION public.backfill_attendance_daily(days_back int DEFAULT 30)
RETURNS int AS $$
DECLARE
  v_pairs record;
  v_count int := 0;
BEGIN
  FOR v_pairs IN
    SELECT DISTINCT class_id, date FROM public.attendance_records
     WHERE class_id IS NOT NULL AND date >= CURRENT_DATE - days_back
     ORDER BY class_id, date
  LOOP
    PERFORM public.recompute_attendance_daily(v_pairs.class_id, v_pairs.date);
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END
$$ LANGUAGE plpgsql VOLATILE;

-- Run the backfill now so existing data is populated on first migration.
SELECT public.backfill_attendance_daily(30);

COMMIT;
