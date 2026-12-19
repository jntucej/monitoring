-- ============================================================================
-- Migration: Visitor Pass Category & ID Proof Source
-- Purpose: Add visitor category and ID proof source fields to visitor_passes
--          so gate operators can record visitor category, ID proof type,
--          and link existing QR-coded passes.
-- ============================================================================

BEGIN;

-- ── visitor_pass category / id_proof_source ───────────────────────────────
ALTER TABLE public.visitor_passes
  ADD COLUMN IF NOT EXISTS category TEXT;

ALTER TABLE public.visitor_passes
  ADD COLUMN IF NOT EXISTS id_proof_source TEXT;

-- Indexes for filtering by category / id proof type
CREATE INDEX IF NOT EXISTS visitor_passes_category_idx ON public.visitor_passes (category) WHERE category IS NOT NULL;
CREATE INDEX IF NOT EXISTS visitor_passes_id_proof_source_idx ON public.visitor_passes (id_proof_source) WHERE id_proof_source IS NOT NULL;

COMMIT;
