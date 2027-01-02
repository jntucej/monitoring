-- ============================================================================
-- Migration: 20271231000004_permission_sla_config.sql
-- Purpose: Promote the hardcoded per-stage SLA windows from
--   src/app/api/permissions/route.ts (SLA_HOURS) into a data-driven
--   config table, so an operator can change an SLA deadline by editing
--   a row instead of shipping a code change. The app reads this table
--   and falls back to the in-code default when the row is absent
--   (bootstrap-safe on a fresh DB seeded from an older schema.sql).
--
-- Scope (intentionally narrow):
--   * ADDITIVE only — a new table + seed. No existing table altered.
--   * The 48h default + per-stage hours mirror the live SLA_HOURS map
--     in src/app/api/permissions/route.ts exactly, so behaviour is
--     unchanged until someone edits a row.
--   * RLS: gate_app reads (per the stack-wide "app role reads config"
--     convention, e.g. config_exam_eligibility_rules). Writes go through
--     the privileged config surface (admin/sysadmin) — not opened here.
--
-- Replay-safe: IF NOT EXISTS + ON CONFLICT DO NOTHING.
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.config_permission_sla (
  id             SERIAL PRIMARY KEY,
  workflow_type  VARCHAR(32) NOT NULL,   -- hostel | exam | memo | staff_leave | lab_access
  stage          VARCHAR(64) NOT NULL,   -- the acting role/stage the deadline applies to
  sla_hours      INT NOT NULL CHECK (sla_hours >= 1 AND sla_hours <= 24*30),
  description    TEXT,
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_config_permission_sla
  ON public.config_permission_sla (workflow_type, stage);
CREATE INDEX IF NOT EXISTS idx_config_permission_sla_workflow
  ON public.config_permission_sla (workflow_type);

-- Seed = the current hardcoded SLA_HOURS values (source of truth for the
-- bootstrap fallback lives in src/lib/permission-workflow.ts).
INSERT INTO public.config_permission_sla (workflow_type, stage, sla_hours, description) VALUES
  -- hostel chain: caretaker -> deputy_warden -> hostel_manager -> principal
  ('hostel', 'caretaker',      24, 'Hostel leave: caretaker step'),
  ('hostel', 'deputy_warden',  12, 'Hostel leave: block warden step'),
  ('hostel', 'hostel_manager', 12, 'Hostel leave: hostel manager step'),
  ('hostel', 'principal',      24, 'Hostel leave: principal sign-off'),
  -- exam chain: hod -> oie -> exam_branch -> vice_principal -> principal
  ('exam', 'hod',              48, 'Exam pass: HOD step'),
  ('exam', 'oie',              24, 'Exam pass: OIE step'),
  ('exam', 'exam_branch',      24, 'Exam pass: exam branch step'),
  ('exam', 'vice_principal',   24, 'Exam pass: VP step'),
  ('exam', 'principal',        24, 'Exam pass: principal step'),
  -- memo chain: hod -> principal
  ('memo', 'hod',              48, 'Memo: HOD step'),
  ('memo', 'principal',        48, 'Memo: principal step'),
  -- staff_leave chain: hod -> principal
  ('staff_leave', 'hod',       48, 'Staff leave: HOD step'),
  ('staff_leave', 'principal', 48, 'Staff leave: principal step'),
  -- lab_access chain: faculty -> hod -> principal
  ('lab_access', 'faculty',    24, 'Lab access: faculty step'),
  ('lab_access', 'hod',        24, 'Lab access: HOD step'),
  ('lab_access', 'principal',  24, 'Lab access: principal step')
ON CONFLICT (workflow_type, stage) DO NOTHING;

-- RLS: the app role reads config rows (the stack's config-table convention).
-- A fresh DB created from an older schema.sql may not have RLS enabled on a
-- brand-new table, so guard the ALTER like the other config migrations do.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE oid = 'public.config_permission_sla'::regclass
             AND relrowsecurity = false) THEN
    ALTER TABLE public.config_permission_sla ENABLE ROW LEVEL SECURITY;
  END IF;
END
$$;

DROP POLICY IF EXISTS config_permission_sla_gate_app ON public.config_permission_sla;
CREATE POLICY config_permission_sla_gate_app
  ON public.config_permission_sla FOR SELECT TO gate_app USING (true);

COMMIT;
