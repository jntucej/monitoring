-- ============================================================================
-- Migration: 20280616000002_hod_seeds.sql
-- Purpose: Seed one HOD user per department (10 total) + employee_details
--          rows with is_hod=true. Idempotent — ON CONFLICT DO NOTHING on
--          the deterministic user ids so re-running never duplicates.
--
-- Notes:
--   - users.department_id is a TEXT department CODE (matches departments.code),
--     not the departments.id UUID.
--   - employee_details.employee_id is CHAR(20) — keep ids ≤ 20 chars.
--   - All seeded HODs are SSO-only (password_hash IS NULL). They can set
--     their first password via /api/auth/change-password (blank current).
--   - The CSE HOD (Dr. Ramesh Kumar) is multi-dept: see
--     20280616000001_m1_department_wiring.sql for the junction seed.
-- ============================================================================

BEGIN;

INSERT INTO public.users (id, unique_id, name, email, role, status, department_id) VALUES
  ('b0000001-0000-0000-0000-000000000001', 'HOD-CYS-001',  'HOD - Cyber Security',        'hod.cys@ucej.in',  'hod', 'ACTIVE', 'CYS'),
  ('b0000001-0000-0000-0000-000000000002', 'HOD-DSCE-001', 'HOD - Data Science and AI',   'hod.dsce@ucej.in', 'hod', 'ACTIVE', 'DSCE'),
  ('b0000001-0000-0000-0000-000000000003', 'HOD-EEE-001',  'HOD - EEE',                   'hod.eee@ucej.in',  'hod', 'ACTIVE', 'EEE'),
  ('b0000001-0000-0000-0000-000000000004', 'HOD-EPS-001',  'HOD - EPS',                   'hod.eps@ucej.in',  'hod', 'ACTIVE', 'EPS'),
  ('b0000001-0000-0000-0000-000000000005', 'HOD-ECE-001',  'HOD - ECE',                   'hod.ece@ucej.in',  'hod', 'ACTIVE', 'ECE'),
  ('b0000001-0000-0000-0000-000000000006', 'HOD-ED-001',   'HOD - Engineering Design',    'hod.ed@ucej.in',   'hod', 'ACTIVE', 'ED'),
  ('b0000001-0000-0000-0000-000000000007', 'HOD-IT-001',   'HOD - IT',                    'hod.it@ucej.in',   'hod', 'ACTIVE', 'IT'),
  ('b0000001-0000-0000-0000-000000000008', 'HOD-ME-001',   'HOD - Mechanical Engg',       'hod.me@ucej.in',   'hod', 'ACTIVE', 'ME'),
  ('53f42e12-c244-4b84-b24f-a0b2c6f0631a', 'HOD-CSE-001',  'Dr. Ramesh Kumar',           'hod@college.edu',  'hod', 'ACTIVE', 'CSE'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'HOD-TEST-001', 'Test HOD',                   'hod.test@ucej.in', 'hod', 'ACTIVE', 'CSE')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.employee_details (user_id, employee_id, designation, department_id, is_hod) VALUES
  ('b0000001-0000-0000-0000-000000000001', 'HODCYS001', 'Head of Department', 'CYS',  TRUE),
  ('b0000001-0000-0000-0000-000000000002', 'HODDSCE01', 'Head of Department', 'DSCE', TRUE),
  ('b0000001-0000-0000-0000-000000000003', 'HODEEE001', 'Head of Department', 'EEE',  TRUE),
  ('b0000001-0000-0000-0000-000000000004', 'HODEPS001', 'Head of Department', 'EPS',  TRUE),
  ('b0000001-0000-0000-0000-000000000005', 'HODECE001', 'Head of Department', 'ECE',  TRUE),
  ('b0000001-0000-0000-0000-000000000006', 'HODED001',  'Head of Department', 'ED',   TRUE),
  ('b0000001-0000-0000-0000-000000000007', 'HODIT001',  'Head of Department', 'IT',   TRUE),
  ('b0000001-0000-0000-0000-000000000008', 'HODME001',  'Head of Department', 'ME',   TRUE),
  ('53f42e12-c244-4b84-b24f-a0b2c6f0631a', 'HODCSE001', 'Head of Department', 'CSE',  TRUE),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'HODTEST01', 'Head of Department', 'CSE',  TRUE)
ON CONFLICT (user_id) DO UPDATE
  SET designation = EXCLUDED.designation,
      department_id = EXCLUDED.department_id,
      is_hod = EXCLUDED.is_hod;

COMMIT;
