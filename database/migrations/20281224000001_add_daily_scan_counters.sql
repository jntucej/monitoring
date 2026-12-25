-- Migration: 20281224000001_add_daily_scan_counters.sql
-- Purpose: Add per-user daily scan counters to campus_occupancy so the
--          admin presence view can display full IN/OUT counts and anomaly
--          tags per person per day, satisfying the multi-entry/exit counter
--          requirement without breaking existing code.
--
-- Columns added:
--   scan_count    total gate scans today (in + out)
--   in_count      GATE_IN events today
--   out_count     GATE_OUT events today
--   anomalies[]   anomaly tags (e.g. UNAPPROVED_MIDDAY_EXIT)
--
-- The update_campus_occupancy_on_movement trigger is also rewritten to
-- increment these counters on every movement_logs insert.

BEGIN;

-- ── 1. Add counter columns to campus_occupancy ────────────────────────────
ALTER TABLE public.campus_occupancy
  ADD COLUMN IF NOT EXISTS scan_count       int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS in_count         int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS out_count        int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS anomalies        text[] NOT NULL DEFAULT '{}'::text[];

-- ── 2. Backfill existing rows from movement_logs ──────────────────────────
UPDATE public.campus_occupancy co
SET scan_count  = m.scan_count,
    in_count    = m.in_count,
    out_count   = m.out_count,
    anomalies   = m.anomalies
FROM (
  SELECT user_id,
         COUNT(*)::int                                     AS scan_count,
         COUNT(*) FILTER (WHERE direction = 'IN')::int     AS in_count,
         COUNT(*) FILTER (WHERE direction = 'OUT')::int    AS out_count,
         ARRAY_AGG(DISTINCT reason) FILTER (WHERE reason LIKE 'UNAPPROVED_%') AS anomalies
  FROM public.movement_logs
  WHERE timestamp >= (CURRENT_DATE AT TIME ZONE 'Asia/Kolkata')::date::timestamptz
    AND timestamp <  ((CURRENT_DATE + INTERVAL '1 day') AT TIME ZONE 'Asia/Kolkata')
  GROUP BY user_id
) m
WHERE co.user_id = m.user_id;

-- ── 3. Rewrite the trigger to maintain counters on every new scan ─────────
CREATE OR REPLACE FUNCTION public.update_campus_occupancy_on_movement()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE
  v_user UUID;
  v_anomaly text;
BEGIN
  v_user := NEW.user_id;
  IF v_user IS NOT NULL THEN
    -- Detect unapproved mid-day exit: an OUT without a matching permission/pass
    v_anomaly := NULL;
    IF NEW.direction = 'OUT' THEN
      -- Check if there's an active permission covering this exit window
      PERFORM 1
      FROM public.permissions p
      WHERE p.user_id = NEW.user_id
        AND p.status = 'APPROVED'
        AND p.valid_from <= NEW.timestamp
        AND (p.valid_until IS NULL OR p.valid_until > NEW.timestamp)
        AND (p.allowed_location_ids IS NULL OR NEW.location_id = ANY(p.allowed_location_ids))
      LIMIT 1;

      IF NOT FOUND THEN
        v_anomaly := 'UNAPPROVED_MIDDAY_EXIT';
      END IF;
    END IF;

    INSERT INTO campus_occupancy (user_id, current_status, last_location_id, last_log_id, last_updated,
                                  scan_count, in_count, out_count, anomalies)
    VALUES (v_user, NEW.direction, NEW.location_id, NEW.id, NEW.timestamp,
            1,
            CASE WHEN NEW.direction = 'IN'  THEN 1 ELSE 0 END,
            CASE WHEN NEW.direction = 'OUT' THEN 1 ELSE 0 END,
            CASE WHEN v_anomaly IS NOT NULL THEN ARRAY[v_anomaly] ELSE '{}'::text[] END)
    ON CONFLICT (user_id) DO UPDATE
    SET current_status = EXCLUDED.current_status,
        last_location_id = EXCLUDED.last_location_id,
        last_log_id    = EXCLUDED.last_log_id,
        last_updated   = EXCLUDED.last_updated,
        scan_count    = campus_occupancy.scan_count + EXCLUDED.scan_count,
        in_count      = campus_occupancy.in_count + EXCLUDED.in_count,
        out_count     = campus_occupancy.out_count + EXCLUDED.out_count,
        anomalies     = CASE
                          WHEN EXCLUDED.anomalies <> '{}'::text[]
                          THEN campus_occupancy.anomalies || EXCLUDED.anomalies
                          ELSE campus_occupancy.anomalies
                        END;
  END IF;
  RETURN NEW;
END; $function$;

-- ── 4. Register migration ────────────────────────────────────────────────
INSERT INTO public.schema_migrations (version, filename, checksum, applied_at)
VALUES (
  '20281224000001',
  '20281224000001_add_daily_scan_counters.sql',
  'pending-checksum',
  NOW()
) ON CONFLICT DO NOTHING;

COMMIT;
