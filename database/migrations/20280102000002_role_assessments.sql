-- ============================================================================
-- Migration: 20280102000002_role_assessments.sql
-- Purpose: Per-role assessment / knowledge-verification infrastructure.
--   Closes the role-discovery gap "no assessment table for any role".
--   Additive, replay-safe.
-- ============================================================================

BEGIN;

-- Assessment catalogue: one row per (role_key, assessment_id) defining
-- what a role should be verified on. Operators seed this via a future
-- admin surface or direct SQL. No built-in LMS/SCORM — this is the repo's
-- native assessment registry.
CREATE TABLE IF NOT EXISTS public.role_assessments (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role_key        TEXT NOT NULL,              -- one of the 29 app role keys
  assessment_id   TEXT NOT NULL,              -- stable key (e.g. 'gate-scanner-basics')
  title           TEXT NOT NULL,
  description     TEXT,
  version         INT NOT NULL DEFAULT 1,     -- for content updates
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  passing_score   INT NOT NULL DEFAULT 70,    -- percentage
  time_limit_min  INT,                        -- optional time limit
  metadata        JSONB NOT NULL DEFAULT '{}', -- flexible: questions, resources, etc.
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_role_assessments
  ON public.role_assessments (role_key, assessment_id);
CREATE INDEX IF NOT EXISTS idx_role_assessments_role
  ON public.role_assessments (role_key);

-- Per-user assessment progress: tracks completion attempts and results.
-- One row per (user_id, assessment_id). Mirrors the onboarding_progress
-- pattern (UNIQUE + monotonic-complete + in-code closed catalogue).
CREATE TABLE IF NOT EXISTS public.role_assessment_progress (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id           UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  assessment_id     TEXT NOT NULL,
  role_key          TEXT NOT NULL,            -- denormalized for quick filter
  status            TEXT NOT NULL DEFAULT 'not_started'
                      CHECK (status IN ('not_started','in_progress','passed','failed','expired')),
  score             INT,                      -- percentage achieved
  started_at        TIMESTAMPTZ,
  completed_at      TIMESTAMPTZ,
  attempt_count     INT NOT NULL DEFAULT 0,
  last_attempt_at   TIMESTAMPTZ,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_role_assessment_progress
  ON public.role_assessment_progress (user_id, assessment_id);
CREATE INDEX IF NOT EXISTS idx_role_assessment_progress_user
  ON public.role_assessment_progress (user_id);
CREATE INDEX IF NOT EXISTS idx_role_assessment_progress_role
  ON public.role_assessment_progress (role_key);

-- RLS: gate_app reads both tables (config-table convention).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE oid = 'public.role_assessments'::regclass
             AND relrowsecurity = false) THEN
    ALTER TABLE public.role_assessments ENABLE ROW LEVEL SECURITY;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_class WHERE oid = 'public.role_assessment_progress'::regclass
             AND relrowsecurity = false) THEN
    ALTER TABLE public.role_assessment_progress ENABLE ROW LEVEL SECURITY;
  END IF;
END $$;

DROP POLICY IF EXISTS role_assessments_gate_app ON public.role_assessments;
CREATE POLICY role_assessments_gate_app
  ON public.role_assessments FOR SELECT TO gate_app USING (true);

DROP POLICY IF EXISTS role_assessment_progress_gate_app ON public.role_assessment_progress;
CREATE POLICY role_assessment_progress_gate_app
  ON public.role_assessment_progress FOR SELECT TO gate_app USING (true);

-- Self-record
DO $$
DECLARE
  has_filename BOOLEAN; has_checksum BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='schema_migrations' AND column_name='filename') INTO has_filename;
  SELECT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='public' AND table_name='schema_migrations' AND column_name='checksum') INTO has_checksum;
  IF has_filename AND has_checksum THEN
    INSERT INTO public.schema_migrations (version, filename, applied_at, checksum)
    VALUES ('20280102000002','20280102000002_role_assessments.sql',NOW(),
            md5('20280102000002_role_assessments'))
    ON CONFLICT (version) DO NOTHING;
  ELSIF has_filename THEN
    INSERT INTO public.schema_migrations (version, filename, applied_at)
    VALUES ('20280102000002','20280102000002_role_assessments.sql',NOW())
    ON CONFLICT (version) DO NOTHING;
  ELSE
    INSERT INTO public.schema_migrations (version, applied_at)
    VALUES ('20280102000002', NOW())
    ON CONFLICT (version) DO NOTHING;
  END IF;
END $$;

COMMIT;
