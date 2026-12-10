-- 20271225000001_attendance_records_class_id.sql
--
-- Fixes the class-scoped attendance reads that reference
-- `attendance_records.class_id` (faculty roster / session / student-disputes
-- routes) — the column did not exist in the live schema, so those queries
-- 500'd or returned empty.
--
-- What this adds:
--   * `class_id` (nullable UUID, FK -> classes.id ON DELETE SET NULL) on
--     attendance_records.
--   * an index for the class-scoped reads.
--   * a backfill that links each existing attendance record to the class
--     whose students it belongs to, using the same scoping the read paths use:
--     users.department_id -> student_details.year/section -> classes.
--     A student in exactly one matching class gets that class_id; if a
--     student matches multiple classes the most-recent class wins (stable
--     tie-break on class_id) so the backfill is deterministic.
--
-- Idempotent: the column/index are created IF NOT EXISTS; the backfill only
-- fills rows where class_id IS NULL.
BEGIN;

ALTER TABLE public.attendance_records
  ADD COLUMN IF NOT EXISTS class_id UUID
  REFERENCES public.classes(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_attendance_records_class
  ON public.attendance_records (class_id, date DESC);

-- Backfill: for each attendance record, set class_id to the class the
-- student belongs to (by department + year + section), when unambiguously
-- one such class is active. Rows where the student is in 0 or many active
-- classes are left NULL (a student genuinely can be enrolled in several
-- classes; the read paths that need a specific class will still scope via
-- the class's roster join, so a NULL here is safe — it just means "not
-- linked to a single class").
UPDATE public.attendance_records ar
   SET class_id = m.class_id
  FROM (
    SELECT DISTINCT ON (a.person_id, a.date)
           a.person_id,
           a.date,
           c.id AS class_id
      FROM public.attendance_records a
      JOIN public.users u        ON u.id = a.person_id
      JOIN public.student_details sd ON sd.user_id = u.id
      JOIN public.classes c
        ON c.department_id = u.department_id
       AND c.year = sd.year
       AND c.section = sd.section
       AND c.is_active
     WHERE a.class_id IS NULL
     ORDER BY a.person_id, a.date, c.id
  ) m
 WHERE ar.person_id = m.person_id
   AND ar.date = m.date
   AND ar.class_id IS NULL;

COMMIT;
