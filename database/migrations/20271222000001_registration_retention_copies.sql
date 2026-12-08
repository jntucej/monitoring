-- database/migrations/20271222000001_registration_retention_copies.sql
-- 4-way retention ledger for archived course registrations.
--
-- The 4-way record (HoD, advisor, student, academic office) is a compliance
-- requirement: when a registration is academically verified, a copy is
-- stamped into this table for each of the four parties so the archive is
-- traceable to named custodians (Steward → Owner → Custodian model).
--
-- The verify route (POST /api/admin/registrations/verify) writes the copies
-- atomically inside withOutboxTransaction alongside the outbox event + audit.
--
-- Idempotent: unique (student_id, academic_year, semester_no, party_code)
-- ensures re-verification of the same record upserts rather than duplicates.
--
-- Retention TTL is read from retention_policy_rules (artifact_type
-- 'registration_copy') at archive time; the JNTUH 8-yr degree window is
-- the cold R2 default.

BEGIN;

CREATE TABLE IF NOT EXISTS public.registration_retention_copies (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id        UUID NOT NULL,
  academic_year     TEXT NOT NULL,
  semester_no       INTEGER NOT NULL,
  regulation_id     TEXT,
  party_code        TEXT NOT NULL
    CHECK (party_code IN ('hod', 'advisor', 'student', 'academic_office')),
  party_user_id     UUID,
  copy_reference    TEXT,
  academic_verified_by UUID,
  archived_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  retain_until      TIMESTAMPTZ,
  r2_key            TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, academic_year, semester_no, party_code)
);

CREATE INDEX IF NOT EXISTS idx_reg_retention_copies_student
  ON public.registration_retention_copies (student_id, academic_year);

CREATE INDEX IF NOT EXISTS idx_reg_retention_copies_retain
  ON public.registration_retention_copies (retain_until) WHERE retain_until IS NOT NULL;

COMMIT;
