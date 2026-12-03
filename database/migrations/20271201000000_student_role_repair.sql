-- ============================================================================
-- 20271201000000_student_role_repair.sql
--
-- Targeted, idempotent repair for the student role surface.
--
-- The live dev database was created from an older baseline and is missing
-- several tables that the student APIs already query. The historical
-- migrations that introduced them are NOT replayable against the current
-- schema (e.g. the existing `assignments` table has no `status` column, so
-- 20270116000001 aborts on its index). This migration creates only what the
-- student APIs need, with the exact columns they select, and is safe to run
-- repeatedly.
--
-- Adds:
--   config_exam_eligibility_rules  (75% / 65% policy source of truth + seed)
--   attendance_disputes            (student dispute workflow)
--   attendance_condonations        (condonation workflow)
--   marks                          (published grade card)
--   library_books, library_issues  (library account)
--   scholarships                   (aid records)
--   mess_counters, mess_interest_polls,
--   mess_interest_votes,
--   mess_interest_conversions      (mess interest polls)
--
-- No existing table is dropped or rewritten.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 0. auth.uid() shim (historical migrations create policies against it; the
--    app connects as postgres, but the function must exist for the DDL below).
-- ----------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS auth;
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT COALESCE(
    current_setting('app.current_user_id', true)::uuid,
    current_setting('request.jwt.claim.sub', true)::uuid
  )
$$;

-- ----------------------------------------------------------------------------
-- 1. Exam eligibility policy (source of truth for the 75% / 65% bands).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.config_exam_eligibility_rules (
  id                      SERIAL PRIMARY KEY,
  min_attendance_pct      NUMERIC(5,2) NOT NULL DEFAULT 75.00,
  condonation_min_pct     NUMERIC(5,2) NOT NULL DEFAULT 65.00,
  require_fees_paid       BOOLEAN NOT NULL DEFAULT true,
  require_academic_active BOOLEAN NOT NULL DEFAULT true,
  updated_at              TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE public.config_exam_eligibility_rules
  ADD COLUMN IF NOT EXISTS condonation_min_pct NUMERIC(5,2) NOT NULL DEFAULT 65.00;

INSERT INTO public.config_exam_eligibility_rules
  (id, min_attendance_pct, condonation_min_pct, require_fees_paid, require_academic_active)
VALUES (1, 75.00, 65.00, true, true)
ON CONFLICT (id) DO NOTHING;
-- Keep the sequence ahead of the seeded id.
SELECT setval(
  pg_get_serial_sequence('public.config_exam_eligibility_rules', 'id'),
  GREATEST((SELECT COALESCE(MAX(id), 1) FROM public.config_exam_eligibility_rules), 1)
);

-- ----------------------------------------------------------------------------
-- 2. Attendance disputes (student -> faculty inbox).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.attendance_disputes (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  person_id     UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  date          DATE NOT NULL,
  reason        TEXT NOT NULL,
  evidence      TEXT,
  status        TEXT NOT NULL DEFAULT 'OPEN'
                CHECK (status IN ('OPEN','IN_REVIEW','RESOLVED','DISMISSED')),
  resolution    TEXT,
  resolved_by   UUID REFERENCES public.users(id) ON DELETE SET NULL,
  resolved_at   TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (person_id, date, status)
);
CREATE INDEX IF NOT EXISTS idx_attendance_disputes_person_status
  ON public.attendance_disputes(person_id, status, date DESC);
CREATE INDEX IF NOT EXISTS idx_attendance_disputes_status
  ON public.attendance_disputes(status, created_at DESC);

CREATE OR REPLACE FUNCTION public.handle_attendance_disputes_updated()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_attendance_disputes_updated ON public.attendance_disputes;
CREATE TRIGGER trg_attendance_disputes_updated
  BEFORE UPDATE ON public.attendance_disputes
  FOR EACH ROW EXECUTE FUNCTION public.handle_attendance_disputes_updated();

ALTER TABLE public.attendance_disputes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS attendance_disputes_student_own ON public.attendance_disputes;
CREATE POLICY attendance_disputes_student_own ON public.attendance_disputes
  FOR ALL TO authenticated
  USING (person_id = auth.uid())
  WITH CHECK (person_id = auth.uid());
DROP POLICY IF EXISTS attendance_disputes_admin ON public.attendance_disputes;
CREATE POLICY attendance_disputes_admin ON public.attendance_disputes
  FOR ALL TO authenticated
  USING (public.is_admin_self())
  WITH CHECK (public.is_admin_self());

-- ----------------------------------------------------------------------------
-- 3. Attendance condonations (Student -> HOD -> CAC/Principal).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.attendance_condonations (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id            UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  regulation_code       TEXT NOT NULL DEFAULT 'JJR23',
  academic_year         TEXT NOT NULL,
  semester              INT NOT NULL CHECK (semester BETWEEN 1 AND 8),
  aggregate_pct         NUMERIC(5,2) NOT NULL,
  grounds_category      TEXT NOT NULL CHECK (grounds_category IN ('MEDICAL','INSTITUTIONAL_DEPUTATION')),
  absence_from          DATE NOT NULL,
  absence_to            DATE NOT NULL,
  missed_hours          INT NOT NULL CHECK (missed_hours > 0),
  proof_storage_key     TEXT,
  fee_challan_ref       TEXT,
  fee_cleared           BOOLEAN NOT NULL DEFAULT false,
  status                TEXT NOT NULL DEFAULT 'PENDING_HOD' CHECK (
                        status IN ('PENDING_HOD','PENDING_CAC','APPROVED','REJECTED')),
  hod_endorsed_by       UUID REFERENCES public.users(id) ON DELETE SET NULL,
  hod_endorsed_at       TIMESTAMPTZ,
  cac_resolution_no     TEXT,
  cac_decided_by        UUID REFERENCES public.users(id) ON DELETE SET NULL,
  cac_decided_at        TIMESTAMPTZ,
  created_at            TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_attendance_condonations_student
  ON public.attendance_condonations (student_id, status);
CREATE INDEX IF NOT EXISTS idx_attendance_condonations_hod
  ON public.attendance_condonations (hod_endorsed_by) WHERE hod_endorsed_by IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 4. Marks (student grade card reads PUBLISHED rows only).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.marks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.users(id),
  class_id UUID,
  subject_code TEXT,
  exam_type TEXT NOT NULL CHECK (exam_type IN ('INTERNAL','EXTERNAL','CONTINUOUS')),
  academic_year INT NOT NULL,
  term TEXT,
  max_marks NUMERIC(6,2) NOT NULL DEFAULT 100,
  score NUMERIC(6,2),
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','SUBMITTED','LOCKED','PUBLISHED')),
  entered_by UUID REFERENCES public.users(id),
  submitted_at TIMESTAMPTZ,
  locked_by UUID,
  locked_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  correction_reason TEXT,
  corrected_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (student_id, subject_code, exam_type, academic_year, term)
);
CREATE INDEX IF NOT EXISTS idx_marks_student ON public.marks (student_id);
CREATE INDEX IF NOT EXISTS idx_marks_class ON public.marks (class_id, exam_type);
CREATE INDEX IF NOT EXISTS idx_marks_status ON public.marks (status);

-- ----------------------------------------------------------------------------
-- 5. Library account.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.library_books (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  author TEXT,
  isbn TEXT,
  copies INT NOT NULL DEFAULT 1,
  shelf TEXT
);
CREATE TABLE IF NOT EXISTS public.library_issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.users(id),
  book_id UUID NOT NULL REFERENCES public.library_books(id),
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  due_at TIMESTAMPTZ,
  returned_at TIMESTAMPTZ,
  fine NUMERIC(8,2) DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ISSUED' CHECK (status IN ('ISSUED','RETURNED','OVERDUE','LOST'))
);
CREATE INDEX IF NOT EXISTS idx_lib_issues_student ON public.library_issues (student_id, status);

-- ----------------------------------------------------------------------------
-- 6. Scholarships.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.scholarships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.users(id),
  scheme TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'APPLIED' CHECK (status IN ('APPLIED','APPROVED','DISBURSED','REJECTED','EXPIRED')),
  amount NUMERIC(10,2),
  academic_year INT,
  notes TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_scholarships_student ON public.scholarships (student_id, status);

-- ----------------------------------------------------------------------------
-- 7. Mess interest polls.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.mess_counters (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name       text NOT NULL,
  block_id   text,
  active     boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.mess_interest_polls (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposed_item     text NOT NULL,
  meal_type         text NOT NULL,
  scheduled_for     date,
  counter_id        uuid REFERENCES public.mess_counters(id),
  target_scope      text NOT NULL DEFAULT 'mess',
  opens_at          timestamptz NOT NULL DEFAULT now(),
  closes_at         timestamptz NOT NULL,
  participation_min numeric NOT NULL DEFAULT 0.40,
  approval_min      numeric NOT NULL DEFAULT 0.60,
  status            text NOT NULL DEFAULT 'open'
                      CHECK (status IN ('open', 'closed', 'approved', 'rejected')),
  result            jsonb,
  created_by        uuid NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.mess_interest_votes (
  poll_id  uuid NOT NULL REFERENCES public.mess_interest_polls(id) ON DELETE CASCADE,
  user_id  uuid NOT NULL,
  vote     text NOT NULL CHECK (vote IN ('yes', 'maybe', 'no')),
  voted_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (poll_id, user_id)
);
CREATE TABLE IF NOT EXISTS public.mess_interest_conversions (
  poll_id         uuid PRIMARY KEY REFERENCES public.mess_interest_polls(id) ON DELETE CASCADE,
  session_id      uuid NOT NULL REFERENCES public.mess_days(id) ON DELETE CASCADE,
  yes_voters      int NOT NULL,
  actually_served int NOT NULL,
  conversion_pct  numeric,
  recorded_at     timestamptz NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 8. Grants (match the rest of the schema).
-- ----------------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE ON public.config_exam_eligibility_rules TO gate_app, admin, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.attendance_disputes TO gate_app, admin, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.attendance_condonations TO gate_app, admin, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.marks TO gate_app, admin, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.library_books, public.library_issues TO gate_app, admin, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.scholarships TO gate_app, admin, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.mess_counters, public.mess_interest_polls,
  public.mess_interest_votes, public.mess_interest_conversions TO gate_app, admin, authenticated;

COMMIT;
