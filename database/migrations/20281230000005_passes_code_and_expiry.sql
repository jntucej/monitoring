-- ============================================================================
-- Migration: 20281230000005_passes_code_and_expiry
-- Purpose: audit finding F-P1-06 — operator/passes/batch-verify reads
--          `public.passes.code` / `expires_at` / `status = 'ACTIVE'`, but
--          the table (schema.sql:1485) has neither column and the only
--          writer (admin/passes) never issued codes → the operator
--          batch-verify endpoint 500s on every call and no admin-issued
--          pass can ever be verified at the gate.
--
-- Additive + idempotent:
--   * `code`       — operator-issued verification code (unique when set)
--   * `expires_at` — enforcement deadline; backfilled from valid_to so
--                    pre-existing rows become batch-verifiable
-- ============================================================================

BEGIN;

ALTER TABLE public.passes
  ADD COLUMN IF NOT EXISTS code       TEXT,
  ADD COLUMN IF NOT EXISTS expires_at TIMESTAMPTZ;

-- Legacy rows: their validity window is valid_from/valid_to; the expiry
-- enforcer is the same deadline.
UPDATE public.passes
   SET expires_at = valid_to
 WHERE expires_at IS NULL AND valid_to IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS passes_code_uq
  ON public.passes (code) WHERE code IS NOT NULL;

CREATE INDEX IF NOT EXISTS passes_active_expiry_idx
  ON public.passes (status, expires_at);

COMMIT;
