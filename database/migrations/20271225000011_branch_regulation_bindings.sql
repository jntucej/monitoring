-- ============================================================================
-- Create branch_regulation_bindings — the backend config that maps a
-- (branch_code, regulation_code, scope_mode) cohort to assignment_mode,
-- target admission years, assigned sections, and the allocation window.
--
-- Root cause (the latent defect flagged in TASK-05): the catalog route
-- (src/app/api/config/catalog/route.ts), the admin window route
-- (src/app/api/admin/branch-regulation-bindings/.../window/route.ts), and
-- curriculum-studio.ts all READ/WRITE this table, but it was never created
-- — the catalog's .catch(() => []) silently masked the missing relation, so
-- the branch-mapping config the prompt wants ("let Admin configure the
-- branch/section mapping") had no table to live in.
--
-- The column contract is authoritative from the three writers:
--   - id uuid PK (gen_random_uuid())
--   - branch_code, regulation_code, scope_mode  (the natural key)
--   - assignment_mode ('AUTO' | 'MANUAL')
--   - target_admission_years integer[]  (pass [] for "all")
--   - assigned_sections text[]           (section_id or section_name list)
--   - allocation_window_status ('DRAFT' | 'OPEN' | 'CLOSED' | ...)
--   - window_opens_at / window_closes_at timestamptz NULL
--   - is_active boolean
--   - UNIQUE (branch_code, regulation_code, scope_mode)  (the ON CONFLICT target)
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.branch_regulation_bindings (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id   uuid NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000',
  branch_code text NOT NULL,
  regulation_code text NOT NULL,
  scope_mode  text NOT NULL DEFAULT 'ALL',
  assignment_mode text NOT NULL DEFAULT 'MANUAL'
              CHECK (assignment_mode IN ('AUTO', 'MANUAL')),
  target_admission_years integer[] NOT NULL DEFAULT '{}',
  assigned_sections text[] NOT NULL DEFAULT '{}',
  allocation_window_status text NOT NULL DEFAULT 'DRAFT'
              CHECK (allocation_window_status IN ('DRAFT', 'OPEN', 'CLOSING', 'CLOSED', 'LOCKED')),
  window_opens_at timestamptz,
  window_closes_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- the natural key the writers' ON CONFLICT targets
  CONSTRAINT branch_regulation_bindings_natural_key
    UNIQUE (branch_code, regulation_code, scope_mode)
);

COMMENT ON TABLE public.branch_regulation_bindings IS
  'Backend config mapping a (branch, regulation, scope) cohort to its '
  'assignment mode, target admission years, assigned sections, and allocation '
  'window. The catalog + admin + import pipeline read this — it is the '
  'single source of truth for branch/section auto-mapping (TASK-05 Phase 3).';

-- ----------------------------------------------------------------------------
-- Seed the institution's ACTIVE binding: CC + JJR23 → the one active
-- class_sections row (so the import's auto-grouping + the catalog both see a
-- real mapping). assigned_sections holds the section_id (NOT the branch
-- short_name) so the commit's section lookup hits. Idempotent.
-- ----------------------------------------------------------------------------
INSERT INTO public.branch_regulation_bindings
  (branch_code, regulation_code, scope_mode, assignment_mode,
   target_admission_years, assigned_sections, allocation_window_status, is_active)
SELECT
  'CC', 'JJR23', 'ALL', 'AUTO',
  ARRAY[2025, 2026],
  ARRAY[cs.section_id::text],
  'OPEN', true
FROM public.class_sections cs
WHERE cs.is_active AND cs.branch_code = 'CSE'
  AND NOT EXISTS (
    SELECT 1 FROM public.branch_regulation_bindings b
     WHERE b.branch_code = 'CC' AND b.regulation_code = 'JJR23' AND b.scope_mode = 'ALL'
  )
ON CONFLICT (branch_code, regulation_code, scope_mode) DO NOTHING;

-- ----------------------------------------------------------------------------
-- Record the migration
-- ----------------------------------------------------------------------------
DO $$
DECLARE
  has_filename BOOLEAN;
  has_checksum BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'schema_migrations' AND column_name = 'filename'
  ) INTO has_filename;
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'schema_migrations' AND column_name = 'checksum'
  ) INTO has_checksum;

  IF has_filename AND has_checksum THEN
    INSERT INTO public.schema_migrations (version, filename, applied_at, checksum)
    VALUES ('20271225000011', '20271225000011_branch_regulation_bindings.sql', NOW(),
            md5('20271225000011_branch_regulation_bindings'))
    ON CONFLICT (version) DO NOTHING;
  ELSIF has_filename THEN
    INSERT INTO public.schema_migrations (version, filename, applied_at)
    VALUES ('20271225000011', '20271225000011_branch_regulation_bindings.sql', NOW())
    ON CONFLICT (version) DO NOTHING;
  ELSE
    INSERT INTO public.schema_migrations (version, applied_at)
    VALUES ('20271225000011', NOW())
    ON CONFLICT (version) DO NOTHING;
  END IF;
END
$$;

COMMIT;
