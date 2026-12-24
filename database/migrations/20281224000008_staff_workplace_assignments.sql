-- Migration: 20281224000008_staff_workplace_assignments.sql
-- Purpose: Add public.workplaces and public.workplace_assignments tables for
--          the Workplace & Duty Management module (P4 of staff ops).
--
-- Each workplace is a physical location where staff can be assigned. Each
-- assignment links a staff member to a workplace with a duty category,
-- effective date range, and reporting supervisor.
BEGIN;

-- ── workplaces table ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.workplaces (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name                TEXT NOT NULL,
  code                TEXT NOT NULL UNIQUE,
  building            TEXT,
  block               TEXT,
  floor               TEXT,
  room_or_area        TEXT,
  department          TEXT,
  description         TEXT,
  responsible_supervisor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  associated_staff_ids UUID[] NOT NULL DEFAULT '{}',
  active              BOOLEAN NOT NULL DEFAULT TRUE,
  attendance_scanning_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  applicable_shift_schedules UUID[] NOT NULL DEFAULT '{}',
  effective_from      DATE,
  effective_to        DATE,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workplaces_code ON public.workplaces (code);
CREATE INDEX IF NOT EXISTS idx_workplaces_active ON public.workplaces (active);
CREATE INDEX IF NOT EXISTS idx_workplaces_department ON public.workplaces (department);

-- ── workplace_assignments table ─────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.workplace_assignments (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id            UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  workplace_id        UUID NOT NULL REFERENCES public.workplaces(id) ON DELETE CASCADE,
  assignment_type     TEXT NOT NULL DEFAULT 'secondary'
                      CHECK (assignment_type IN ('primary','secondary','temporary')),
  reporting_supervisor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  duty_category       TEXT,
  effective_from      DATE NOT NULL,
  effective_to        DATE,
  assigned_shift      UUID REFERENCES public.shifts(id) ON DELETE SET NULL,
  assigned_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  assigned_by         UUID REFERENCES public.users(id) ON DELETE SET NULL,
  active              BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE INDEX IF NOT EXISTS idx_workplace_assignments_staff
  ON public.workplace_assignments (staff_id);
CREATE INDEX IF NOT EXISTS idx_workplace_assignments_workplace
  ON public.workplace_assignments (workplace_id);
CREATE INDEX IF NOT EXISTS idx_workplace_assignments_active
  ON public.workplace_assignments (active, effective_from, effective_to);

-- ── RLS: staff read own assignments; admin/sysadmin all ─────────────────
ALTER TABLE public.workplaces ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workplace_assignments ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='workplaces'
      AND policyname='workplaces_read_all'
  ) THEN
    CREATE POLICY workplaces_read_all ON public.workplaces
      FOR SELECT TO authenticated
      USING (active = TRUE OR current_setting('app.current_user_role', true) IN ('admin','sysadmin'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='workplace_assignments'
      AND policyname='workplace_assignments_own'
  ) THEN
    CREATE POLICY workplace_assignments_own ON public.workplace_assignments
      FOR ALL TO authenticated
      USING (staff_id = current_setting('app.current_user_id', true)::uuid
             OR current_setting('app.current_user_role', true) IN ('admin','sysadmin'))
      WITH CHECK (staff_id = current_setting('app.current_user_id', true)::uuid
                  OR current_setting('app.current_user_role', true) IN ('admin','sysadmin'));
  END IF;
END $$;

-- ── register migration ──────────────────────────────────────────────────
INSERT INTO public.schema_migrations (version, filename, checksum, applied_at)
VALUES (
  '20281224000008',
  '20281224000008_staff_workplace_assignments.sql',
  'pending-checksum',
  NOW()
) ON CONFLICT DO NOTHING;

COMMIT;
