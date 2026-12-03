-- ============================================================================
-- 20271201000001_student_role_repair_fees.sql
--
-- Second half of the student-role repair. Adds the remaining tables the
-- student surface reads but the live dev DB never got:
--   fee_items, fee_payment_references, scholarship_awards
--   class_leaderboards (materialized view powering /student/class-dashboard)
--
-- Idempotent and additive. No existing table is dropped or rewritten.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Fees.
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fee_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.users(id),
  fee_type TEXT NOT NULL,
  amount NUMERIC(10,2) NOT NULL,
  paid NUMERIC(10,2) NOT NULL DEFAULT 0,
  due_date DATE,
  status TEXT NOT NULL DEFAULT 'DUE' CHECK (status IN ('DUE','PARTIAL','PAID','WAIVED')),
  receipt_no TEXT,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_fees_student ON public.fee_items (student_id, status);

CREATE TABLE IF NOT EXISTS public.fee_payment_references (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL,
  utr_ref TEXT NOT NULL,
  pay_method TEXT NOT NULL CHECK (pay_method IN ('SBI_COLLECT','UPI','CARD')),
  amount_inr NUMERIC(12,2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'PENDING_WEBHOOK'
         CHECK (status IN ('PENDING_WEBHOOK','RECONCILED','FAILED','WAIVED')),
  reconciled_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. Scholarship awards (read by /api/student/fees aid section).
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.scholarship_awards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL,
  scheme_name TEXT NOT NULL,
  amount NUMERIC(12,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING'
         CHECK (status IN ('PENDING','APPROVED','AWARDED','REJECTED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_scholarship_awards_student
  ON public.scholarship_awards (student_id, status);

-- ----------------------------------------------------------------------------
-- 3. Class leaderboard materialized view (student class dashboard).
--    Mirrors migration 20270131000023_achievements.sql.
-- ----------------------------------------------------------------------------
CREATE MATERIALIZED VIEW IF NOT EXISTS public.class_leaderboards AS
SELECT
  COALESCE(sd.department, 'GEN') || '-' || COALESCE(sd.semester, '1') || '-' || COALESCE(sd.section, 'A') AS class_id,
  u.id AS student_id,
  u.unique_id AS roll_no,
  u.name AS full_name,
  COALESCE(sd.department, 'GEN') AS department,
  COALESCE(
    (SELECT ROUND(100.0 * COUNT(*) FILTER (WHERE ar.status = 'PRESENT') / NULLIF(COUNT(*), 0), 1)
       FROM public.attendance_records ar
      WHERE ar.person_id = u.id),
    0
  ) AS attendance_pct,
  COALESCE(
    (SELECT ROUND(AVG(m.score * 100.0 / NULLIF(m.max_marks, 0))::numeric, 1)
       FROM public.marks m
      WHERE m.student_id = u.id),
    0
  ) AS marks_pct,
  (SELECT COUNT(*)::int FROM public.user_achievements ua WHERE ua.user_id = u.id) AS achievement_count
FROM public.users u
JOIN public.student_details sd ON sd.user_id = u.id
WHERE u.role = 'student' AND u.deleted_at IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_class_leaderboards_pk
  ON public.class_leaderboards (class_id, student_id);

-- ----------------------------------------------------------------------------
-- 4. Grants.
-- ----------------------------------------------------------------------------
GRANT SELECT, INSERT, UPDATE ON public.fee_items TO gate_app, admin, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.fee_payment_references TO gate_app, admin, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.scholarship_awards TO gate_app, admin, authenticated;
GRANT SELECT ON public.class_leaderboards TO gate_app, admin, authenticated;

COMMIT;
