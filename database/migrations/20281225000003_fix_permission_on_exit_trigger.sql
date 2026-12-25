-- ============================================================================
-- Migration: 20281225000003_fix_permission_on_exit_trigger.sql
-- Purpose: Repoint two movement-log trigger functions at the current
--   permissions schema. A prior rename dropped the columns the triggers read
--   (permissions.user_id → student_user_id; valid_from/valid_until →
--   from_date/to_date; completed_at → used_at; anomalies uses || not +), so
--   every movement_log insert raised "column p.user_id does not exist" and
--   broke the whole gate path. Additive + replay-safe (CREATE OR REPLACE).
-- ============================================================================

BEGIN;

-- 1. complete_permission_on_exit --------------------------------------------
CREATE OR REPLACE FUNCTION public.complete_permission_on_exit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  perm_id uuid;
BEGIN
  IF NEW.direction <> 'OUT' OR NEW.user_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT id INTO perm_id
  FROM public.permissions
  WHERE student_user_id = NEW.user_id
    AND status = 'APPROVED'
    AND from_date <= NEW.timestamp
    AND (to_date IS NULL OR to_date > NEW.timestamp)
    AND (allowed_location_ids IS NULL OR NEW.location_id = ANY(allowed_location_ids))
  ORDER BY to_date ASC NULLS LAST
  LIMIT 1
  FOR UPDATE;

  IF perm_id IS NOT NULL THEN
    UPDATE public.permissions
    SET status = 'COMPLETED',
        used_at_gate = NEW.location_id,
        used_at = NEW.timestamp,
        updated_at = NOW()
    WHERE id = perm_id;
  END IF;

  RETURN NEW;
END;
$fn$;

-- 2. update_campus_occupancy_on_movement -------------------------------------
CREATE OR REPLACE FUNCTION public.update_campus_occupancy_on_movement()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $fn$
DECLARE
  v_user UUID;
  v_anomaly text;
BEGIN
  v_user := NEW.user_id;
  IF v_user IS NOT NULL THEN
    v_anomaly := NULL;
    IF NEW.direction = 'OUT' THEN
      PERFORM 1
      FROM public.permissions p
      WHERE p.student_user_id = NEW.user_id
        AND p.status = 'APPROVED'
        AND p.from_date <= NEW.timestamp
        AND (p.to_date IS NULL OR p.to_date > NEW.timestamp)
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
        anomalies     = campus_occupancy.anomalies || EXCLUDED.anomalies;
  END IF;
  RETURN NEW;
END;
$fn$;

DO $$
DECLARE has_filename BOOLEAN; has_checksum BOOLEAN;
BEGIN
  SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='schema_migrations' AND column_name='filename') INTO has_filename;
  SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='schema_migrations' AND column_name='checksum') INTO has_checksum;
  IF has_filename AND has_checksum THEN
    INSERT INTO public.schema_migrations (version, filename, applied_at, checksum)
    VALUES ('20281225000003','20281225000003_fix_permission_on_exit_trigger.sql',NOW(), md5('20281225000003_fix_permission_on_exit_trigger'))
    ON CONFLICT (version) DO NOTHING;
  ELSIF has_filename THEN
    INSERT INTO public.schema_migrations (version, filename, applied_at)
    VALUES ('20281225000003', NOW())
    ON CONFLICT (version) DO NOTHING;
  ELSE
    INSERT INTO public.schema_migrations (version, applied_at)
    VALUES ('20281225000003', NOW())
    ON CONFLICT (version) DO NOTHING;
  END IF;
END $$;

COMMIT;
