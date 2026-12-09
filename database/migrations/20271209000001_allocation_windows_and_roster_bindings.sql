-- 20271209000001_allocation_windows_and_roster_bindings.sql
-- Pre-made curriculum / allocation-window / roster-binding layer.
--
-- allocation_windows  — per-cohort OPEN/CLOSED gate + FCFS/CGPA seat rule.
-- roster_bindings     — explicit student→cohort binding (htNo/name/cgpa/advisor/section).
--
-- Idempotent: CREATE TABLE IF NOT EXISTS.

CREATE TABLE IF NOT EXISTS public.allocation_windows (
  window_id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  curriculum_section_id UUID NOT NULL,
  cohort_label         TEXT NOT NULL,
  status               VARCHAR(16) NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','CLOSED')),
  opens_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closes_at            TIMESTAMPTZ NOT NULL,
  seat_rule            VARCHAR(32) NOT NULL DEFAULT 'FCFS+CGPA',
  source_type          VARCHAR(32) NOT NULL DEFAULT 'TEMPLATE',
  created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_allocation_windows_section
  ON public.allocation_windows (curriculum_section_id);

CREATE TABLE IF NOT EXISTS public.roster_bindings (
  binding_id   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  window_id    UUID NOT NULL REFERENCES public.allocation_windows (window_id) ON DELETE CASCADE,
  student_id   UUID NOT NULL,
  ht_no        VARCHAR(32) NOT NULL,
  name         TEXT NOT NULL,
  cgpa         NUMERIC(4,2) NOT NULL DEFAULT 0,
  advisor_id   UUID,
  status       VARCHAR(32) NOT NULL DEFAULT 'ROSTER_READY'
               CHECK (status IN ('ROSTER_READY','REGISTERED','AUTO_MAPPED_PENDING_APPROVAL')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (window_id, student_id)
);

CREATE INDEX IF NOT EXISTS idx_roster_bindings_window ON public.roster_bindings (window_id);
CREATE INDEX IF NOT EXISTS idx_roster_bindings_student ON public.roster_bindings (student_id);
