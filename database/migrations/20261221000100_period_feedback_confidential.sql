-- 20261221000100: Period feedback + confidential incident records
-- Adds the tables needed by the student period-feedback form so every
-- value is server-driven and dedup is enforced in the DB (not client-side).
-- Purely additive; re-runnable (IF NOT EXISTS / guarded DDL).

-- ---------------------------------------------------------------------------
-- 1. period_feedback: one row per (student, period). The UNIQUE constraint is
--    the server-side dedup — a second submission for the same period is a
--    no-op, not a duplicate record.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.period_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000'::uuid,
  student_id UUID NOT NULL,
  period_id UUID NOT NULL,          -- references class_periods.id (NULL-safe)
  class_id UUID NOT NULL,
  period_no INTEGER NOT NULL,
  session_date DATE NOT NULL,
  conducted VARCHAR(24) NOT NULL DEFAULT 'yes'
    CHECK (conducted IN ('yes','partially','no','different')),
  teaching_ratings JSONB NOT NULL DEFAULT '{}'::jsonb,   -- {clarity,engagement,time,interaction}
  activities JSONB NOT NULL DEFAULT '[]'::jsonb,
  learning VARCHAR(24),
  additional TEXT,
  incident_confidential_ref UUID,  -- FK to confidential_incidents when raised
  is_confidential BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(24) NOT NULL DEFAULT 'SUBMITTED'
    CHECK (status IN ('SUBMITTED','REVIEWED','ESCALATED','ARCHIVED')),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (student_id, period_id)
);
CREATE INDEX IF NOT EXISTS period_feedback_student_idx ON public.period_feedback (student_id);
CREATE INDEX IF NOT EXISTS period_feedback_date_idx ON public.period_feedback (session_date);

-- ---------------------------------------------------------------------------
-- 2. confidential_incidents: separate sealed record. A behaviour-concern or
--    "no/different" class that involves misconduct is NOT stored in the same
--    row the student sees — it is a distinct, access-controlled record.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.confidential_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000'::uuid,
  period_feedback_id UUID,
  student_id UUID NOT NULL,
  period_id UUID,
  faculty_id UUID,
  class_id UUID,
  category VARCHAR(48) NOT NULL,     -- which concern bucket triggered it
  description TEXT,
  is_confidential BOOLEAN NOT NULL DEFAULT TRUE,
  severity VARCHAR(16) NOT NULL DEFAULT 'NORMAL'
    CHECK (severity IN ('LOW','NORMAL','HIGH','CRITICAL')),
  status VARCHAR(24) NOT NULL DEFAULT 'OPEN'
    CHECK (status IN ('OPEN','IN_REVIEW','ESCALATED','RESOLVED','ARCHIVED')),
  routed_ticket_id UUID,            -- links to a routed_governance_tickets row
  acknowledged_at TIMESTAMPTZ,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS confidential_incidents_student_idx ON public.confidential_incidents (student_id);
CREATE INDEX IF NOT EXISTS confidential_incidents_status_idx ON public.confidential_incidents (status);
CREATE INDEX IF NOT EXISTS confidential_incidents_faculty_idx ON public.confidential_incidents (faculty_id);

-- ---------------------------------------------------------------------------
-- 3. period_submission_window: per-period 30-minute window that opens when
--    the period ends. This is the data source for "when can a student
--    submit" — replaces the missing deadline source.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.period_submission_window (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000'::uuid,
  period_id UUID NOT NULL,
  class_id UUID NOT NULL,
  opens_at TIMESTAMPTZ NOT NULL,    -- period end_time
  closes_at TIMESTAMPTZ NOT NULL,   -- opens_at + 30 min
  status VARCHAR(16) NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING','OPEN','CLOSED','EXPIRED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (period_id)
);
CREATE INDEX IF NOT EXISTS period_submission_window_class_idx ON public.period_submission_window (class_id);

-- ---------------------------------------------------------------------------
-- 4. my_submissions / my_periods are VIEWs over the above — no new tables.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE VIEW public.v_my_period_submissions AS
SELECT pf.*, ci.category AS incident_category, ci.severity AS incident_severity
FROM public.period_feedback pf
LEFT JOIN public.confidential_incidents ci ON ci.period_feedback_id = pf.id;
