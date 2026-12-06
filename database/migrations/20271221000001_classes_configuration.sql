-- ============================================================================
-- Migration: 20271221000001_classes_configuration
-- Purpose: Rich class configuration so rules, schedules, and approvals work
--          without gaps (identity, capacity thresholds, staffing, curriculum,
--          credits/eval rules, attendance windows).
--
-- Additive-only: every DDL is IF NOT EXISTS. Idempotent: safe to re-run.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- classes — additional configuration columns
-- ----------------------------------------------------------------------------
ALTER TABLE public.classes
  ADD COLUMN IF NOT EXISTS program           TEXT,                     -- B.Tech Regular / Lateral Entry / M.Tech
  ADD COLUMN IF NOT EXISTS regulation        TEXT,                     -- JJR23 / R18 / R22
  ADD COLUMN IF NOT EXISTS academic_year     TEXT,                     -- 2026-27
  ADD COLUMN IF NOT EXISTS semester          INTEGER DEFAULT 1,       -- 1..8
  ADD COLUMN IF NOT EXISTS instructional_days INTEGER DEFAULT 90,     -- instructional days per semester
  ADD COLUMN IF NOT EXISTS min_students      INTEGER,                 -- min to offer an elective / course
  ADD COLUMN IF NOT EXISTS max_students      INTEGER,                 -- hard cap on section strength
  ADD COLUMN IF NOT EXISTS min_attendance_pct INTEGER DEFAULT 75,     -- min aggregate attendance %
  ADD COLUMN IF NOT EXISTS condonation_pct   INTEGER DEFAULT 65,      -- condonation band floor %
  ADD COLUMN IF NOT EXISTS ci_pct            INTEGER DEFAULT 25,      -- CIE weightage %
  ADD COLUMN IF NOT EXISTS see_pct           INTEGER DEFAULT 75,      -- SEE weightage %
  ADD COLUMN IF NOT EXISTS pass_threshold_pct INTEGER DEFAULT 40,     -- combined pass %
  ADD COLUMN IF NOT EXISTS see_pass_threshold_pct INTEGER DEFAULT 35, -- min SEE %
  ADD COLUMN IF NOT EXISTS credits           INTEGER DEFAULT 0,       -- standard semester credits
  ADD COLUMN IF NOT EXISTS class_incharge_id UUID
    REFERENCES public.users(id) ON DELETE SET NULL;                   -- section coordinator

CREATE INDEX IF NOT EXISTS idx_classes_program        ON public.classes(program);
CREATE INDEX IF NOT EXISTS idx_classes_reg_yr_sem     ON public.classes(regulation, academic_year, semester);
CREATE INDEX IF NOT EXISTS idx_classes_incharge       ON public.classes(class_incharge_id);

COMMENT ON TABLE public.classes IS 'Teaching group with full academic configuration (program, regulation, credits, eval & attendance rules).';

-- ----------------------------------------------------------------------------
-- Seed sample values for existing classes (idempotent)
-- ----------------------------------------------------------------------------
UPDATE public.classes
   SET program      = COALESCE(NULLIF(program, ''), 'B.Tech Regular'),
       regulation   = COALESCE(NULLIF(regulation, ''), 'JJR23'),
       academic_year = COALESCE(NULLIF(academic_year, ''), '2026-27'),
       semester     = COALESCE(semester, 1),
       instructional_days = COALESCE(instructional_days, 90),
       min_attendance_pct = COALESCE(min_attendance_pct, 75),
       condonation_pct    = COALESCE(condonation_pct, 65),
       ci_pct             = COALESCE(ci_pct, 25),
       see_pct            = COALESCE(see_pct, 75),
       pass_threshold_pct = COALESCE(pass_threshold_pct, 40),
       see_pass_threshold_pct = COALESCE(see_pass_threshold_pct, 35),
       credits            = COALESCE(credits, 0)
 WHERE TRUE;

COMMIT;
