-- scripts/seed-dev-dataset.sql
--
-- Deterministic, dev-only dataset for the isolated gate_monitor database.
-- Idempotent: every row is inserted ON CONFLICT (id) DO NOTHING with a
-- fixed UUID derived from its index, so re-runs are no-ops.
--
-- Populates what the real presence / gates / activity endpoints need:
--   * N students + faculty/staff users
--   * student_details (department, hostel_block, roll, regulation)
--   * campus_occupancy (IN / OUT / unknown) — the source of the panel counts
--   * a handful of today's attendance_records (drives the at-risk cohort)
--
-- NOT a migration: demo data must never enter the schema history. Apply
-- manually against the dev DB only:
--   docker exec -i gate_postgres psql -U postgres -d gate_monitor \
--     < scripts/seed-dev-dataset.sql
--
-- The 3,000-student dataset is generated deterministically by
-- scripts/generate-seed-dataset.mjs (see below); this file is a small,
-- hand-auditable smoke set that proves the data path end-to-end.

\set ON_ERROR_STOP 1
BEGIN;

-- ── Departments used by the presence "by-branch" split ───────────────────
INSERT INTO public.departments (code, name) VALUES
  ('CSE', 'Computer Science & Engineering'),
  ('EEE', 'Electrical & Electronics Engineering'),
  ('MEC', 'Mechanical Engineering'),
  ('CIV', 'Civil Engineering')
ON CONFLICT (code) DO NOTHING;

-- ── Students (12) ──────────────────────────────────────────────────────────
-- id = c0000001-…-c000000c so re-runs are idempotent.
INSERT INTO public.users (id, handle, name, email, role, password_hash, unique_id, status) VALUES
  ('c0000001-0000-0000-0000-000000000001', 'st0001', 'Student 0001', 'st0001@cej.example', 'student', '$2a$10$devseed', '25JJ1A0101', 'ACTIVE'),
  ('c0000001-0000-0000-0000-000000000002', 'st0002', 'Student 0002', 'st0002@cej.example', 'student', '$2a$10$devseed', '25JJ1A0102', 'ACTIVE'),
  ('c0000001-0000-0000-0000-000000000003', 'st0003', 'Student 0003', 'st0003@cej.example', 'student', '$2a$10$devseed', '25JJ1A0103', 'ACTIVE'),
  ('c0000001-0000-0000-0000-000000000004', 'st0004', 'Student 0004', 'st0004@cej.example', 'student', '$2a$10$devseed', '25JJ1B0101', 'ACTIVE'),
  ('c0000001-0000-0000-0000-000000000005', 'st0005', 'Student 0005', 'st0005@cej.example', 'student', '$2a$10$devseed', '25JJ2A0101', 'ACTIVE'),
  ('c0000001-0000-0000-0000-000000000006', 'st0006', 'Student 0006', 'st0006@cej.example', 'student', '$2a$10$devseed', '25JJ2A0102', 'ACTIVE'),
  ('c0000001-0000-0000-0000-000000000007', 'st0007', 'Student 0007', 'st0007@cej.example', 'student', '$2a$10$devseed', '25JJ2B0101', 'ACTIVE'),
  ('c0000001-0000-0000-0000-000000000008', 'st0008', 'Student 0008', 'st0008@cej.example', 'student', '$2a$10$devseed', '25JJ3A0101', 'ACTIVE'),
  ('c0000001-0000-0000-0000-000000000009', 'st0009', 'Student 0009', 'st0009@cej.example', 'student', '$2a$10$devseed', '25JJ3A0102', 'ACTIVE'),
  ('c0000001-0000-0000-0000-00000000000a', 'st0010', 'Student 0010', 'st0010@cej.example', 'student', '$2a$10$devseed', '25JJ3B0101', 'ACTIVE'),
  ('c0000001-0000-0000-0000-00000000000b', 'st0011', 'Student 0011', 'st0011@cej.example', 'student', '$2a$10$devseed', '25JJ1A0104', 'ACTIVE'),
  ('c0000001-0000-0000-0000-00000000000c', 'st0012', 'Student 0012', 'st0012@cej.example', 'student', '$2a$10$devseed', '25JJ2B0102', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

-- ── Faculty / staff (3) ───────────────────────────────────────────────────
INSERT INTO public.users (id, handle, name, email, role, password_hash, unique_id, status) VALUES
  ('c0000002-0000-0000-0000-000000000001', 'fac001', 'Dr. Faculty 001', 'fac001@cej.example', 'faculty', '$2a$10$devseed', 'FAC-0001', 'ACTIVE'),
  ('c0000002-0000-0000-0000-000000000002', 'staff01', 'Staff 001', 'staff01@cej.example', 'staff', '$2a$10$devseed', 'STF-0001', 'ACTIVE'),
  ('c0000002-0000-0000-0000-000000000003', 'hod001', 'Dr. HOD 001', 'hod001@cej.example', 'hod', '$2a$10$devseed', 'HOD-0001', 'ACTIVE')
ON CONFLICT (id) DO NOTHING;

-- ── student_details (department + hostel_block + roll) ────────────────────
-- user_id is the first user UUID above (c0000001-…-<hex>).
INSERT INTO public.student_details (user_id, roll, year, section, department, branch, semester, regulation, course, hostel_block) VALUES
  ('c0000001-0000-0000-0000-000000000001', '25CC1A0101', 3, 'A', 'CSE', 'CSE', 5, 'JJR23', 'B.TECH', 'A'),
  ('c0000001-0000-0000-0000-000000000002', '25CC1A0102', 3, 'A', 'CSE', 'CSE', 5, 'JJR23', 'B.TECH', 'A'),
  ('c0000001-0000-0000-0000-000000000003', '25CC1A0103', 3, 'A', 'CSE', 'CSE', 5, 'JJR23', 'B.TECH', 'B'),
  ('c0000001-0000-0000-0000-000000000004', '25CC1D0201', 3, 'B', 'EEE', 'EEE', 5, 'JJR23', 'B.TECH', NULL),
  ('c0000001-0000-0000-0000-000000000005', '25CC1A0201', 2, 'A', 'EEE', 'EEE', 3, 'JJR23', 'B.TECH', 'C'),
  ('c0000001-0000-0000-0000-000000000006', '25CC1A0202', 2, 'A', 'MEC', 'MEC', 3, 'JJR23', 'B.TECH', 'C'),
  ('c0000001-0000-0000-0000-000000000007', '25CC5A0301', 2, 'B', 'MEC', 'MEC', 3, 'JJR23', 'B.TECH', NULL),
  ('c0000001-0000-0000-0000-000000000008', '25CC1S0401', 1, 'A', 'CIV', 'CIV', 1, 'JJR23', 'B.TECH', 'D'),
  ('c0000001-0000-0000-0000-000000000009', '25CC1S0402', 1, 'A', 'CIV', 'CIV', 1, 'JJR23', 'B.TECH', 'D'),
  ('c0000001-0000-0000-0000-00000000000a', '25CC1S0403', 1, 'B', 'CIV', 'CIV', 1, 'JJR23', 'B.TECH', NULL),
  ('c0000001-0000-0000-0000-00000000000b', '25CC1A0104', 3, 'A', 'CSE', 'CSE', 5, 'JJR23', 'B.TECH', 'A'),
  ('c0000001-0000-0000-0000-00000000000c', '25CC1A0302', 2, 'B', 'MEC', 'MEC', 3, 'JJR23', 'B.TECH', 'C')
ON CONFLICT (user_id) DO UPDATE SET
  roll       = EXCLUDED.roll,
  department = EXCLUDED.department,
  branch     = EXCLUDED.branch,
  hostel_block = EXCLUDED.hostel_block;

-- ── campus_occupancy: IN / OUT / unknown ──────────────────────────────────
-- 5 IN, 4 OUT, 3 unknown (no row) so every panel tile is populated.
DELETE FROM public.campus_occupancy WHERE user_id BETWEEN
  'c0000001-0000-0000-0000-000000000001' AND 'c0000002-0000-0000-0000-000000000003';

INSERT INTO public.campus_occupancy (user_id, current_status) VALUES
  ('c0000001-0000-0000-0000-000000000001', 'IN'),   -- st0001 hostel A, attending
  ('c0000001-0000-0000-0000-000000000002', 'IN'),   -- st0002 hostel A, attending
  ('c0000001-0000-0000-0000-000000000003', 'IN'),   -- st0003 hostel B, NOT attending → at-risk
  ('c0000001-0000-0000-0000-000000000004', 'OUT'),  -- st0004 no hostel
  ('c0000001-0000-0000-0000-000000000005', 'OUT'),  -- st0005 hostel C
  ('c0000001-0000-0000-0000-000000000006', 'OUT'),
  ('c0000001-0000-0000-0000-000000000007', 'IN'),   -- st0007 hostel? no → not at-risk
  ('c0000002-0000-0000-0000-000000000001', 'IN'),   -- faculty on campus
  ('c0000002-0000-0000-0000-000000000002', 'OUT'),  -- staff off campus
  ('c0000002-0000-0000-0000-000000000003', 'IN')    -- hod on campus
ON CONFLICT (user_id) DO UPDATE SET current_status = EXCLUDED.current_status;
-- st0008, st0009, st0010, st0011, st0012 intentionally have no row → UNKNOWN.

-- ── Today's attendance: st0001 + st0002 present (so st0003 is the at-risk
--    "in hostel but not in class" cohort member). ──────────────────────────
DELETE FROM public.attendance_records
 WHERE date = CURRENT_DATE AND status = 'present'
   AND person_id IN (
     'c0000001-0000-0000-0000-000000000001',
     'c0000001-0000-0000-0000-000000000002'
   );

INSERT INTO public.attendance_records (person_id, date, status) VALUES
  ('c0000001-0000-0000-0000-000000000001', CURRENT_DATE, 'present'),
  ('c0000001-0000-0000-0000-000000000002', CURRENT_DATE, 'present');

COMMIT;

SELECT
  'students=' || (SELECT count(*) FROM public.users WHERE role = 'student')
  || ' occupancy=' || (SELECT count(*) FROM public.campus_occupancy)
  || ' student_details=' || (SELECT count(*) FROM public.student_details)
  || ' attendance(today)=' || (SELECT count(*) FROM public.attendance_records WHERE date = CURRENT_DATE)
  AS dev_dataset;
