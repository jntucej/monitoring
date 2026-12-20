// database/migrations/20271231000004_anomaly_detail_lookup.sql
-- Phase 5: incident detail endpoint needs a fast person→anomaly lookup.
-- Idempotent.
CREATE INDEX IF NOT EXISTS idx_flags_person_created
  ON public.presence_reconciliation_flags (person_id, created_at DESC);
