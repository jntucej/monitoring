-- 20271209000002_branch_regulation_catalog_layer.sql
-- Multi-branch / multi-regulation catalog layer (zero-hardcoding).
--
-- Extends the EXISTING public.academic_branches and public.academic_regulations
-- with the columns the catalog + admin studio need. Adds two new tables:
--   public.branch_regulation_bindings  (auto vs manual curriculum/window control)
--   public.subject_equivalency_maps is already in declarative_kernel; we
--   only add the missing columns if absent.
--
-- Idempotent: every DDL is IF NOT EXISTS / ADD COLUMN IF NOT EXISTS.
--
-- Single-tenant convention: no tenant_id / institution_id columns (the repo
-- seeds public.tenants.code = 'JNTUH_Cej' and does not fan out tenant UUIDs).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ── 1. Extend academic_branches ─────────────────────────────────────────────
ALTER TABLE public.academic_branches
  ADD COLUMN IF NOT EXISTS program_code   VARCHAR(32) NOT NULL DEFAULT 'B.Tech.',
  ADD COLUMN IF NOT EXISTS default_sections TEXT[] NOT NULL DEFAULT ARRAY['A'],
  ADD COLUMN IF NOT EXISTS assignment_mode  VARCHAR(16) NOT NULL DEFAULT 'AUTO'
                          CHECK (assignment_mode IN ('AUTO', 'MANUAL')),
  ADD COLUMN IF NOT EXISTS auto_show_on_pages BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS linked_regulation_codes TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- ── 2. Extend academic_regulations ──────────────────────────────────────────
-- (status + version already exist from zero_hardcoding_campus_os migration;
--  the new columns below are the credit/attendance/batch/clone fields the
--  pasted architecture doc wants.)
ALTER TABLE public.academic_regulations
  ADD COLUMN IF NOT EXISTS name              TEXT,
  ADD COLUMN IF NOT EXISTS min_credits      NUMERIC(4,1) NOT NULL DEFAULT 20.0,
  ADD COLUMN IF NOT EXISTS max_credits      NUMERIC(4,1) NOT NULL DEFAULT 28.0,
  ADD COLUMN IF NOT EXISTS attendance_gate_pct NUMERIC(5,2) NOT NULL DEFAULT 75.00,
  ADD COLUMN IF NOT EXISTS condonation_floor_pct NUMERIC(5,2) NOT NULL DEFAULT 65.00,
  ADD COLUMN IF NOT EXISTS target_batches_label TEXT,
  ADD COLUMN IF NOT EXISTS cloned_from_code  VARCHAR(32),
  ADD COLUMN IF NOT EXISTS rollback_pointer   VARCHAR(32),
  ADD COLUMN IF NOT EXISTS rules_payload      JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS approved_by        UUID,
  ADD COLUMN IF NOT EXISTS published_at       TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- ── 3. Branch <-> Regulation bindings (auto vs manual + allocation window) ──
CREATE TABLE IF NOT EXISTS public.branch_regulation_bindings (
  id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_code              VARCHAR(32) NOT NULL REFERENCES public.academic_branches(code) ON DELETE CASCADE,
  regulation_code          VARCHAR(32) NOT NULL REFERENCES public.academic_regulations(code) ON DELETE CASCADE,
  scope_mode               VARCHAR(24) NOT NULL DEFAULT 'SINGLE_BRANCH'
                           CHECK (scope_mode IN ('SINGLE_BRANCH', 'SHARED_FIRST_YEAR', 'OPEN_ELECTIVE_ALL')),
  assignment_mode          VARCHAR(16) NOT NULL DEFAULT 'AUTO'
                           CHECK (assignment_mode IN ('AUTO', 'MANUAL')),
  target_admission_years   INT[] NOT NULL DEFAULT '{}',
  assigned_sections        TEXT[] NOT NULL DEFAULT '{}',
  allocation_window_status VARCHAR(16) NOT NULL DEFAULT 'CLOSED'
                           CHECK (allocation_window_status IN ('DRAFT', 'OPEN', 'CLOSED')),
  window_opens_at          TIMESTAMPTZ,
  window_closes_at         TIMESTAMPTZ,
  is_active                BOOLEAN NOT NULL DEFAULT TRUE,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (branch_code, regulation_code, scope_mode)
);

CREATE INDEX IF NOT EXISTS idx_bindings_window
  ON public.branch_regulation_bindings (allocation_window_status)
  WHERE is_active;

-- ── 4. Subject equivalency maps — add missing columns if absent ─────────────
-- The table is created in declarative_kernel; only add the new fields.
ALTER TABLE public.subject_equivalency_maps
  ADD COLUMN IF NOT EXISTS approved_by UUID,
  ADD COLUMN IF NOT EXISTS updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- ── 5. RLS (user/role-keyed, matching repo convention) ──────────────────────
ALTER TABLE public.branch_regulation_bindings ENABLE ROW LEVEL SECURITY;

CREATE POLICY binding_read_all ON public.branch_regulation_bindings
  USING (TRUE);

ALTER TABLE public.branch_regulation_bindings FORCE ROW LEVEL SECURITY;
