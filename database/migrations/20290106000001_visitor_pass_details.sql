-- ============================================================================
-- Migration: 20290106000001_visitor_pass_details
-- Purpose: Capture full visitor profile details (age, gender, email, address,
--          ID proof number) on visitor_passes so visitors have the same
--          information depth as students at check-in/check-out.
-- Idempotent: ADD COLUMN IF NOT EXISTS, guarded constraints.
-- ============================================================================
SET lock_timeout = '5s';
SET statement_timeout = '60s';

BEGIN;

ALTER TABLE public.visitor_passes
  ADD COLUMN IF NOT EXISTS visitor_age     INTEGER,
  ADD COLUMN IF NOT EXISTS visitor_gender  TEXT,
  ADD COLUMN IF NOT EXISTS visitor_email   TEXT,
  ADD COLUMN IF NOT EXISTS visitor_address TEXT,
  ADD COLUMN IF NOT EXISTS id_proof_number TEXT;

DO $$
BEGIN
  ALTER TABLE public.visitor_passes
    ADD CONSTRAINT visitor_passes_age_range
    CHECK (visitor_age IS NULL OR (visitor_age >= 0 AND visitor_age <= 120));
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'visitor_passes_age_range skipped: %', SQLERRM;
END $$;

CREATE INDEX IF NOT EXISTS visitor_passes_phone_idx
  ON public.visitor_passes (visitor_phone)
  WHERE visitor_phone IS NOT NULL;

COMMIT;
