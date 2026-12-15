-- Backfill: department setup chain (dept → HOD → faculty → class → assignment).
--
-- 1. Classes: one per (department, year, section) present in student_details
--    (the combos students actually sit in). Idempotent (unique constraint).
--    Junk years outside 1..8 skipped. Existing CSE 3A / EEE 4A kept.
-- 2. HOD of record: if a department has users with role='hod' but no
--    employee_details(is_hod) row, mark the oldest such user as HOD.
--    (Departments whose HOD user has a different department_id are left
--    alone — assign them via POST /api/admin/departments/:id/hod.)
-- 3. Faculty department backfill is intentionally NOT done here: faculty
--    department comes from HR/import data, and guessing from a single
--    subject assignment would mis-scope HOD/faculty consoles. Attendance
--    now keys off student_details membership, so roster/take work without it.
--
-- Safe to re-run. Run: psql "$DATABASE_URL" -f database/migrations/backfill_department_chain.sql
-- (as the postgres superuser; gate_app lacks INSERT on some tables by RLS design).

BEGIN;

INSERT INTO public.classes (department_id, year, section, name, capacity)
SELECT d.department_code,
       c.year,
       coalesce(NULLIF(trim(c.section), ''), 'A'),
       d.department_code || ' ' || c.year || coalesce(NULLIF(trim(c.section), ''), 'A'),
       c.n
  FROM (
    SELECT coalesce(NULLIF(sd.department, ''), sd.branch) AS department_code,
           sd.year::int AS year,
           sd.section,
           count(*)::int AS n
      FROM public.student_details sd
     WHERE sd.year BETWEEN 1 AND 8
       AND coalesce(NULLIF(sd.department, ''), sd.branch) IS NOT NULL
     GROUP BY 1, 2, 3
  ) c
  JOIN (
    SELECT code AS department_code FROM public.departments
  ) d ON d.department_code = c.department_code
 WHERE NOT EXISTS (
   SELECT 1 FROM public.classes cl
    WHERE cl.department_id = c.department_code
      AND cl.year = c.year
      AND cl.section = coalesce(NULLIF(trim(c.section), ''), 'A'))
ON CONFLICT (department_id, year, section) DO NOTHING;

-- HOD of record for departments that have a role='hod' user in-department
-- but no employee_details HOD row yet.
INSERT INTO public.employee_details (user_id, is_hod, department_id, designation)
SELECT u.id, TRUE, u.department_id, 'Head of Department'
  FROM public.users u
 WHERE u.role = 'hod'
   AND u.department_id IS NOT NULL
   AND u.deleted_at IS NULL
   AND EXISTS (SELECT 1 FROM public.departments d WHERE d.code = u.department_id)
   AND NOT EXISTS (
     SELECT 1 FROM public.employee_details ed
      WHERE ed.department_id = u.department_id AND ed.is_hod = TRUE)
 ORDER BY u.created_at ASC
ON CONFLICT (user_id) DO UPDATE
  SET is_hod = TRUE, department_id = EXCLUDED.department_id;

COMMIT;
