-- 20280617000003_exam_schedule.sql
-- Exam-schedule rework: a real schedule table (supersedes the
-- system_settings.exam_schedule JSONB stub) + a question pool for the
-- assignment 1-to-N distribution.
-- Idempotent: safe to re-run.

-- ── Exam schedule ──────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.exam_schedule (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_code VARCHAR(50) NOT NULL,
  exam_type   TEXT NOT NULL DEFAULT 'end_semin',     -- mid_sem | end_semin | unit_test | exam
  exam_date   DATE NOT NULL,
  start_time  TIME,
  end_time    TIME,
  hall        TEXT,                                  -- block / hall code
  audience    JSONB NOT NULL DEFAULT '[]',            -- [{department, year, section}] targets
  created_by  UUID,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.exam_schedule IS
  'Admin-imported exam schedule (CSV import target). One row per subject slot.';

-- ── Question pool (assignment distribution) ───────────────────────────────
CREATE TABLE IF NOT EXISTS public.question_pool (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_code VARCHAR(50) NOT NULL,
  question   TEXT NOT NULL,
  marks      NUMERIC(6,2) NOT NULL DEFAULT 0,
  active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.question_pool IS
  'Per-subject question bank. Assignments distribute 1-to-N: each student is
  dealt a random slice of the pool (or the whole pool when smaller).';

-- Link: which question ids belong to which assignment deal-out.
CREATE TABLE IF NOT EXISTS public.assignment_questions (
  assignment_id UUID NOT NULL REFERENCES public.assignments(id) ON DELETE CASCADE,
  question_id   UUID NOT NULL REFERENCES public.question_pool(id) ON DELETE CASCADE,
  PRIMARY KEY (assignment_id, question_id)
);

COMMENT ON TABLE public.assignment_questions IS
  'Assignment -> question_pool deal-out (the 1-to-N distribution record).';
