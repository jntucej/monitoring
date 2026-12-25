-- Migration: 20281224000002_add_data_integrity_triggers.sql
-- Purpose: Add database-level triggers and indexes for backend efficiency,
--          data integrity, and consistency. These enforce rules at the DB
--          layer so application bugs cannot corrupt gate/attendance data.
--
-- 1. Trigger: Enforce IN→OUT alternation per user (no two consecutive same direction)
-- 2. Trigger: Prevent duplicate scans within dedup window (DB-level backstop)
-- 3. Trigger: Auto-complete permissions when user scans OUT with active pass
-- 4. Trigger: Clean up expired scan_nonces (keep table bounded)
-- 5. Index: Fast per-user per-day scan lookups
-- 6. Index: Fast permission validity checks for mid-day exit detection
-- 7. CHECK constraint: movement_logs.direction must be IN or OUT

BEGIN;

-- ── 1. Trigger: Enforce IN→OUT alternation ─────────────────────────────────
CREATE OR REPLACE FUNCTION public.enforce_scan_alternation()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  last_dir text;
BEGIN
  IF NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT direction INTO last_dir
  FROM public.movement_logs
  WHERE user_id = NEW.user_id
    AND timestamp < NEW.timestamp
  ORDER BY timestamp DESC
  LIMIT 1;

  IF last_dir IS NOT NULL AND last_dir = NEW.direction THEN
    RAISE EXCEPTION
      'SCAN_ALTERNATION_VIOLATION: User % already has a % scan at %. The next scan must be the opposite direction.',
      NEW.user_id, last_dir,
      (SELECT timestamp FROM public.movement_logs WHERE user_id = NEW.user_id AND timestamp < NEW.timestamp ORDER BY timestamp DESC LIMIT 1);
  END IF;

  RETURN NEW;
END; $function$;

DROP TRIGGER IF EXISTS trg_enforce_scan_alternation ON public.movement_logs;
CREATE TRIGGER trg_enforce_scan_alternation
  BEFORE INSERT ON public.movement_logs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_scan_alternation();

-- ── 2. Trigger: Prevent duplicate scans within dedup window (DB backstop) ──
CREATE OR REPLACE FUNCTION public.prevent_duplicate_scan()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  recent_id uuid;
BEGIN
  IF NEW.user_id IS NULL OR NEW.timestamp IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT id INTO recent_id
  FROM public.movement_logs
  WHERE user_id = NEW.user_id
    AND direction = NEW.direction
    AND timestamp >= NEW.timestamp - INTERVAL '5 minutes'
    AND timestamp < NEW.timestamp
  ORDER BY timestamp DESC
  LIMIT 1
  FOR UPDATE;

  IF recent_id IS NOT NULL THEN
    RAISE EXCEPTION
      'DUPLICATE_SCAN: User % already scanned % within the last 5 minutes at %',
      NEW.user_id, NEW.direction,
      (SELECT timestamp FROM public.movement_logs WHERE id = recent_id);
  END IF;

  RETURN NEW;
END; $function$;

DROP TRIGGER IF EXISTS trg_prevent_duplicate_scan ON public.movement_logs;
CREATE TRIGGER trg_prevent_duplicate_scan
  BEFORE INSERT ON public.movement_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_duplicate_scan();

-- ── 3. Trigger: Auto-complete permission on OUT scan ──────────────────────
CREATE OR REPLACE FUNCTION public.complete_permission_on_exit()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
DECLARE
  perm_id uuid;
BEGIN
  IF NEW.direction <> 'OUT' OR NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT id INTO perm_id
  FROM public.permissions
  WHERE user_id = NEW.user_id
    AND status = 'APPROVED'
    AND valid_from <= NEW.timestamp
    AND (valid_until IS NULL OR valid_until > NEW.timestamp)
    AND (allowed_location_ids IS NULL OR NEW.location_id = ANY(allowed_location_ids))
  ORDER BY valid_until ASC NULLS LAST
  LIMIT 1
  FOR UPDATE;

  IF perm_id IS NOT NULL THEN
    UPDATE public.permissions
    SET status = 'COMPLETED',
        used_at_gate = NEW.location_id,
        completed_at = NEW.timestamp,
        updated_at = NOW()
    WHERE id = perm_id;
  END IF;

  RETURN NEW;
END; $function$;

DROP TRIGGER IF EXISTS trg_complete_permission_on_exit ON public.movement_logs;
CREATE TRIGGER trg_complete_permission_on_exit
  AFTER INSERT ON public.movement_logs
  FOR EACH ROW EXECUTE FUNCTION public.complete_permission_on_exit();

-- ── 4. Trigger: Clean up expired scan_nonces ──────────────────────────────
-- This runs as a periodic cleanup via cron, but a trigger on movement_logs
-- can also purge expired nonces opportunistically (bounded to 100 rows).
CREATE OR REPLACE FUNCTION public.cleanup_expired_nonces()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  DELETE FROM public.scan_nonces
  WHERE id IN (
    SELECT id FROM public.scan_nonces
    WHERE expires_at < NOW()
    ORDER BY expires_at ASC
    LIMIT 100 OFFSET 0
  );
  RETURN NEW;
END; $function$;

DROP TRIGGER IF EXISTS trg_cleanup_expired_nonces ON public.movement_logs;
CREATE TRIGGER trg_cleanup_expired_nonces
  AFTER INSERT ON public.movement_logs
  FOR EACH ROW EXECUTE FUNCTION public.cleanup_expired_nonces();

-- ── 5. Index: Fast per-user per-day scan lookups ──────────────────────────
CREATE INDEX IF NOT EXISTS idx_movement_logs_user_day
  ON public.movement_logs (user_id, date_trunc('day', timestamp AT TIME ZONE 'Asia/Kolkata'), direction);

-- ── 6. Index: Fast permission validity checks ─────────────────────────────
CREATE INDEX IF NOT EXISTS idx_permissions_user_validity
  ON public.permissions (requester_user_id, status, from_date, to_date)
  WHERE status = 'APPROVED';

-- ── 7. CHECK constraint: direction must be IN or OUT ──────────────────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'movement_logs_direction_check'
      AND conrelid = 'public.movement_logs'::regclass
  ) THEN
    ALTER TABLE public.movement_logs
      ADD CONSTRAINT movement_logs_direction_check
      CHECK (direction IN ('IN', 'OUT'));
  END IF;
END $$;

-- ── 8. Register migration ─────────────────────────────────────────────────
INSERT INTO public.schema_migrations (version, filename, checksum, applied_at)
VALUES (
  '20281224000002',
  '20281224000002_add_data_integrity_triggers.sql',
  'pending-checksum',
  NOW()
) ON CONFLICT DO NOTHING;

COMMIT;
