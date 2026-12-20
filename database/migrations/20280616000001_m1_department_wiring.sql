-- ============================================================================
-- Migration: 20280616000001_m1_department_wiring.sql
-- Purpose: M:1 department chairing. An HOD may chair more than one
--          department. The dashboard merges KPIs across every chaired
--          department, and /api/hod/dashboard?department=<code> scopes to
--          a single one.
--
-- Design:
--   - user_departments(user_id, department_id, is_primary) — junction.
--   - department_id is a TEXT code (matches users.department_id, which is
--     a department CODE like 'CSE', not the departments.id UUID).
--   - is_primary marks the home department (the one already in
--     users.department_id). It is advisory — the effective set is always
--     "home code UNION all junction rows", so a single-seeded HOD with no
--     junction rows still works.
--   - Seeding: the CSE HOD (Dr. Ramesh Kumar) chairs CSE (primary), CYS
--     and DSCE. Additional HODs can be wired by admin via
--     INSERT INTO user_departments (user_id, department_id, is_primary).
--
-- No application code change is needed for single-department HODs: their
-- effective set resolves to just their home code.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.user_departments (
  user_id       UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  department_id TEXT NOT NULL,
  is_primary    BOOLEAN NOT NULL DEFAULT FALSE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, department_id)
);

CREATE INDEX IF NOT EXISTS user_departments_user_idx ON public.user_departments (user_id);
CREATE INDEX IF NOT EXISTS user_departments_dept_idx ON public.user_departments (department_id);

-- Seed: CSE HOD chairs three departments (CSE primary, CYS + DSCE secondary).
-- Idempotent — re-running is a no-op.
INSERT INTO public.user_departments (user_id, department_id, is_primary) VALUES
  ('53f42e12-c244-4b84-b24f-a0b2c6f0631a', 'CSE',  TRUE),
  ('53f42e12-c244-4b84-b24f-a0b2c6f0631a', 'CYS',  FALSE),
  ('53f42e12-c244-4b84-b24f-a0b2c6f0631a', 'DSCE', FALSE)
ON CONFLICT (user_id, department_id) DO NOTHING;

COMMIT;
