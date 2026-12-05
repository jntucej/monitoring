-- Deterministic class_periods seed for the faculty gatekeeper demo cohort.
-- Idempotent: every INSERT is guarded so it is safe to run repeatedly / on
-- every local boot. No PII.
--
-- Purpose: the gatekeeper seed (faculty_gatekeeper_seed.sql) anchors on
-- Friday (day_of_week 5) and expects class_periods for class c0ffee...0001 to
-- exist. Without them, /api/faculty/state "today" and
-- /api/class-sessions/confirmations/today return zero periods, so the
-- dashboard's "Next up today" and the schedule quick-action render empty.
--
-- This seed is SELF-CONTAINED: it idempotently creates the prerequisite
-- faculty user + class (the SAME deterministic UUIDs the rest of the
-- gatekeeper seed references), then a small weekly class_periods grid. On a
-- bare DB the prerequisites are created; where they already exist the
-- guards no-op.
--
-- NOTE: department_id is TEXT; 'cse' is a stable demo department code. The
-- users insert requires a UNIQUE email/unique_id — both are deterministic.

-- 1) The demo faculty user (deterministic id + role). No-op if it exists.
INSERT INTO public.users (id, unique_id, name, role, email, department_id, status, auth_provider)
VALUES ('d3521b71-84b2-4a61-b155-a670684602e6'::uuid, 'FGK-FAC-001', 'Dr. Gatekeeper Faculty', 'faculty', 'fgk-faculty@demo.local', 'cse', 'ACTIVE', 'email')
ON CONFLICT (id) DO NOTHING;

-- 2) The demo class (deterministic id). No-op if it exists.
INSERT INTO public.classes (id, department_id, year, section, name, class_teacher_id, room_number, capacity, is_active)
VALUES ('c0ffee00-0000-4c5e-a111-000000000001'::uuid, 'cse', 3, 'A', 'CSE-3A', 'd3521b71-84b2-4a61-b155-a670684602e6', 'B-101', 35, TRUE)
ON CONFLICT (id) DO NOTHING;

-- 3) Weekly grid: the faculty's class, Mon-Fri, 2 periods/day (09:00 & 10:15).
--    Friday (day_of_week 5) is the gatekeeper anchor day; both periods included.
INSERT INTO public.class_periods (class_id, period_no, day_of_week, start_time, end_time, hall, faculty_id)
VALUES
  ('c0ffee00-0000-4c5e-a111-000000000001'::uuid, 1, 1, '09:00:00', '10:00:00', 'B-101', 'd3521b71-84b2-4a61-b155-a670684602e6'),
  ('c0ffee00-0000-4c5e-a111-000000000001'::uuid, 2, 1, '10:15:00', '11:15:00', 'B-101', 'd3521b71-84b2-4a61-b155-a670684602e6'),
  ('c0ffee00-0000-4c5e-a111-000000000001'::uuid, 1, 2, '09:00:00', '10:00:00', 'B-102', 'd3521b71-84b2-4a61-b155-a670684602e6'),
  ('c0ffee00-0000-4c5e-a111-000000000001'::uuid, 2, 2, '10:15:00', '11:15:00', 'B-102', 'd3521b71-84b2-4a61-b155-a670684602e6'),
  ('c0ffee00-0000-4c5e-a111-000000000001'::uuid, 1, 3, '09:00:00', '10:00:00', 'B-101', 'd3521b71-84b2-4a61-b155-a670684602e6'),
  ('c0ffee00-0000-4c5e-a111-000000000001'::uuid, 2, 3, '10:15:00', '11:15:00', 'B-101', 'd3521b71-84b2-4a61-b155-a670684602e6'),
  ('c0ffee00-0000-4c5e-a111-000000000001'::uuid, 1, 4, '09:00:00', '10:00:00', 'B-103', 'd3521b71-84b2-4a61-b155-a670684602e6'),
  ('c0ffee00-0000-4c5e-a111-000000000001'::uuid, 2, 4, '10:15:00', '11:15:00', 'B-103', 'd3521b71-84b2-4a61-b155-a670684602e6'),
  ('c0ffee00-0000-4c5e-a111-000000000001'::uuid, 1, 5, '09:00:00', '10:00:00', 'B-101', 'd3521b71-84b2-4a61-b155-a670684602e6'),
  ('c0ffee00-0000-4c5e-a111-000000000001'::uuid, 2, 5, '10:15:00', '11:15:00', 'B-101', 'd3521b71-84b2-4a61-b155-a670684602e6')
ON CONFLICT (class_id, day_of_week, period_no) DO NOTHING;

-- Verification summary (informational; not asserted).
SELECT 'class_periods seeded:', COUNT(*) FROM public.class_periods
WHERE class_id = 'c0ffee00-0000-4c5e-a111-000000000001'::uuid
  AND faculty_id = 'd3521b71-84b2-4a61-b155-a670684602e6';
