-- ============================================================================
-- Migration: 20271230000011_backup_payload_column.sql
-- Purpose: persist the JSON payload of each backup. createDatabaseBackup()
--   builds the full table dump + SHA-256 checksum in memory and previously
--   discarded the payload (only metadata was stored), making server-side
--   restore impossible. Adding `data jsonb` lets restore load the exact
--   checksummed payload.
-- Replay-safe/reversible: ADD COLUMN IF NOT EXISTS; rollback = DROP COLUMN.
-- ============================================================================
ALTER TABLE public.backups ADD COLUMN IF NOT EXISTS data jsonb;
