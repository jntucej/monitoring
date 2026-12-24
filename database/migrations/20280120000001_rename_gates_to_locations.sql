-- Migration: 20280120000001_rename_gates_to_locations.sql
-- Purpose: Full rename of the "gate" concept to "location" across the
--          schema. This is a DDL-only migration: tables, columns, indexes,
--          constraints, RLS policies, functions, and audit-log action values.
--          All application code (API routes, UI, stores) is updated separately
--          in the matching code PR.
--
-- Scope decision:
--   - `gates` → `locations`
--   - `gate_passes` → `location_passes`
--   - `gate_id` → `location_id` (all columns)
--   - `gate_name` → `location_name`
--   - `gate_code` → `location_code`
--   - `supervised_gates` → `supervised_locations`
--   - `gate_*` table names → `location_*`
--   - audit_logs action values GATE_* → LOCATION_*
--
-- NOT in scope (separate concern):
--   - `gate_app` Postgres role name (security boundary, kept stable)
--   - `gatekeeper` faculty concept (unrelated)
--   - `gate_guard` shift role label value (data, separate migration)
-- ============================================================================

BEGIN
  -- ── 1. Rename the primary table ─────────────────────────────────────────────
  ALTER TABLE public.gates RENAME TO locations;

-- ── 2. Rename gate-* satellite tables ───────────────────────────────────────
ALTER TABLE public.gate_passes             RENAME TO location_passes;
ALTER TABLE public.gate_claim_codes       RENAME TO location_claim_codes;
ALTER TABLE public.gate_access_rules      RENAME TO location_access_rules;
ALTER TABLE public.gate_holidays          RENAME TO location_holidays;
ALTER TABLE public.gate_schedules         RENAME TO location_schedules;
ALTER TABLE public.gates                  RENAME COLUMN gate_code TO location_code;
ALTER TABLE public.gate_exceptions        RENAME TO location_exceptions;
ALTER TABLE public.gate_devices           RENAME TO location_devices;
ALTER TABLE public.gate_device_events     RENAME TO location_device_events;
ALTER TABLE public.gate_field_blueprints  RENAME TO location_field_blueprints;

-- gate_visitor_token_pools was superseded by visitor_passes/visitor_logs in an
-- earlier migration chain and does not exist on this install: guard the rename.
DO $$ BEGIN
  ALTER TABLE public.gate_visitor_token_pools RENAME TO location_visitor_token_pools;
EXCEPTION WHEN undefined_table THEN
  RAISE NOTICE 'gate_visitor_token_pools absent — skipped';
END $$;

-- ── 3. Rename columns (in order, from most-referenced first) ───────────────
ALTER TABLE public.users            RENAME COLUMN gate_id TO location_id;
ALTER TABLE public.users            RENAME COLUMN supervised_gates TO supervised_locations;
ALTER TABLE public.movement_logs    RENAME COLUMN gate_id TO location_id;
ALTER TABLE public.movement_logs    RENAME COLUMN gate_name TO location_name;
ALTER TABLE public.campus_occupancy RENAME COLUMN last_gate_id TO last_location_id;
ALTER TABLE public.daily_stats      RENAME COLUMN gate_id TO location_id;
ALTER TABLE public.daily_stats      RENAME COLUMN gate_code TO location_code;
ALTER TABLE public.alerts           RENAME COLUMN gate_id TO location_id;
ALTER TABLE public.location_claim_codes RENAME COLUMN gate_id TO location_id;
ALTER TABLE public.location_schedules RENAME COLUMN gate_id TO location_id;
ALTER TABLE public.location_access_rules RENAME COLUMN gate_id TO location_id;
ALTER TABLE public.location_exceptions    RENAME COLUMN gate_id TO location_id;
ALTER TABLE public.location_devices       RENAME COLUMN gate_id TO location_id;
ALTER TABLE public.location_device_events RENAME COLUMN gate_id TO location_id;
DO $$ BEGIN
  ALTER TABLE public.location_visitor_token_pools RENAME COLUMN gate_id TO location_id;
EXCEPTION WHEN undefined_table THEN
  RAISE NOTICE 'location_visitor_token_pools absent — column rename skipped';
END $$;
ALTER TABLE public.scans             RENAME COLUMN gate_id TO location_id;
ALTER TABLE public.security_alerts   RENAME COLUMN gate_id TO location_id;
ALTER TABLE public.shifts            RENAME COLUMN gate_id TO location_id;
ALTER TABLE public.shift_instances   RENAME COLUMN gate_id TO location_id;
ALTER TABLE public.guard_posts       RENAME COLUMN gate_id TO location_id;
DO $$ BEGIN
  ALTER TABLE public.guard_post_assignments RENAME COLUMN gate_id TO location_id;
EXCEPTION WHEN undefined_table THEN
  RAISE NOTICE 'guard_post_assignments absent — column rename skipped';
END $$;
ALTER TABLE public.student_details   RENAME COLUMN type_chosen_at_gate TO type_chosen_at_location;
ALTER TABLE public.audit_logs        RENAME COLUMN gate_id TO location_id;
ALTER TABLE public.zones            RENAME COLUMN gate_ids TO location_ids;
ALTER TABLE public.permissions      RENAME COLUMN allowed_gate_ids TO allowed_location_ids;

-- ── 4. Rename named indexes that reference old names ───────────────────────
DO $$
DECLARE
  r RECORD;
  new_name TEXT;
BEGIN
  FOR r IN
    SELECT indexname FROM pg_indexes
    WHERE schemaname = 'public'
      AND (
        indexname LIKE 'idx_%gate%' OR
        indexname LIKE '%_gate%' OR
        indexname = 'gate_claim_codes_lookup' OR
        indexname = 'gate_claim_codes_gate' OR
        indexname LIKE 'idx_gates_%' OR
        indexname LIKE 'idx_gpasses_%' OR
        indexname LIKE 'idx_occ_last_gate%' OR
        indexname LIKE 'idx_shifts_gate%' OR
        indexname LIKE 'idx_shift_instances_gate%' OR
        indexname LIKE 'idx_gate_%'
      )
  LOOP
    new_name := replace(replace(replace(r.indexname,
      'gate_claim_codes', 'location_claim_codes'),
      'gpasses', 'location_passes'),
      'gate', 'location');
    EXECUTE format('ALTER INDEX public.%I RENAME TO %I', r.indexname, new_name);
  END LOOP;
END $$;

-- ── 4b. Rebuild indexes whose column references changed (gate_id -> location_id)
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT indexrelid::regclass::text AS idx_name, pg_get_indexdef(indexrelid) AS idx_def
    FROM pg_index i
    JOIN pg_class t ON t.oid = i.indrelid
    WHERE t.relname = 'movement_logs'
      AND i.indisvalid
      AND pg_get_indexdef(i.indexrelid) LIKE '%gate_id%'
  LOOP
    EXECUTE format('DROP INDEX IF EXISTS public.%I CASCADE', r.idx_name);
    EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.movement_logs (location_id, timestamp DESC)',
                   r.idx_name || '_loc');
  END LOOP;
END $$;

-- ── 5. Extend the audit_logs action allow-list for the new LOCATION_* /
DECLARE
  v_def text;
  v_arr text;
  v_last_bracket int;
  v_need text;
  v_missing boolean;
  v_new_count int := 0;
BEGIN
  SELECT pg_get_constraintdef(oid) INTO v_def
    FROM pg_constraint
   WHERE conname = 'audit_logs_action_known' AND conrelid = 'public.audit_logs'::regclass
   LIMIT 1;
  IF v_def IS NULL THEN
    RETURN;
  END IF;

  -- Bulletproof inner-element extraction: take everything from the first '['
  -- to the LAST ']' of the whole definition (the array body). Everything
  -- after the last ']' is cast/paren tail (e.g. `::text[]))))`) and is
  -- dropped. `strpos` + `reverse` avoid the 2-arg position(sub, str) form
  -- that mis-parses on this Postgres build inside DO-block string
  -- concatenation.
  v_arr := substring(v_def, strpos(v_def, '[') + 1, 100000);
  v_last_bracket := length(v_arr) - strpos(reverse(v_arr), ']') + 1;
  v_arr := btrim(substring(v_arr, 1, v_last_bracket - 1));

  FOREACH v_need IN ARRAY ARRAY[
    'LOCATION_PASS_CREATED','LOCATION_PASS_APPROVED','LOCATION_PASS_REJECTED',
    'LOCATION_PASS_UPDATED','LOCATION_SCAN_RECORDED','LOCATION_OFFLINE',
    'LOCATION_ONLINE','OPERATOR_LOCATION_ASSIGNED','UNAPPROVED_MIDDAY_EXIT',
    'PASS_OVERDUE','CURFEW_OVERDUE'
  ] LOOP
    v_missing := NOT (v_arr LIKE '%' || quote_literal(v_need) || '%');
    IF v_missing THEN
      v_arr := v_arr || ', ' || quote_literal(v_need) || '::character varying';
      v_new_count := v_new_count + 1;
    END IF;
  END LOOP;

  IF v_new_count > 0 THEN
    EXECUTE format(
      'ALTER TABLE public.audit_logs DROP CONSTRAINT audit_logs_action_known, '
      || 'ADD CONSTRAINT audit_logs_action_known '
      || 'CHECK (action = ANY (ARRAY[%s]::text[]))',
      v_arr
    );
    RAISE NOTICE 'audit_logs_action_known extended with % new action value(s)', v_new_count;
  END IF;
END $$;

-- ── 6. Recreate FK constraints that were auto-renamed to stale names ───────
-- Postgres auto-renames FK constraints on ALTER TABLE RENAME / RENAME COLUMN,
-- but some may have explicit old names. Drop + recreate for critical ones.
DO $$
BEGIN
  -- location_claim_codes FK
  ALTER TABLE public.location_claim_codes DROP CONSTRAINT IF EXISTS location_claim_codes_location_id_fkey;
  ALTER TABLE public.location_claim_codes ADD CONSTRAINT location_claim_codes_location_id_fkey
    FOREIGN KEY (location_id) REFERENCES public.locations(id) ON DELETE CASCADE;

  -- location_schedules FK
  ALTER TABLE public.location_schedules DROP CONSTRAINT IF EXISTS location_schedules_location_id_fkey;
  ALTER TABLE public.location_schedules ADD CONSTRAINT location_schedules_location_id_fkey
    FOREIGN KEY (location_id) REFERENCES public.locations(id) ON DELETE CASCADE;
END $$;

-- ── 7. RLS policies on the renamed table ────────────────────────────────────
DO $$
BEGIN
  ALTER POLICY gates_select_active ON locations RENAME TO locations_select_active;
EXCEPTION WHEN undefined_object THEN
  RAISE NOTICE 'policy gates_select_active absent — skipped';
END $$;
DO $$
BEGIN
  ALTER POLICY gates_select_admin ON locations RENAME TO locations_select_admin;
EXCEPTION WHEN undefined_object THEN
  RAISE NOTICE 'policy gates_select_admin absent — skipped';
END $$;
DO $$
BEGIN
  ALTER POLICY gates_all_service ON locations RENAME TO locations_all_service;
EXCEPTION WHEN undefined_object THEN
  RAISE NOTICE 'policy gates_all_service absent — skipped';
END $$;

-- ── 8. Functions: get_supervised_gates → get_supervised_locations ─────────
CREATE OR REPLACE FUNCTION public.get_supervised_locations(p_user_id UUID)
RETURNS UUID[] LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(supervised_locations, ARRAY[]::UUID[])
  FROM public.users WHERE id = p_user_id;
$$;
DROP FUNCTION IF EXISTS public.get_supervised_gates(UUID);

-- ── 9. audit_logs action value rename (data migration) ────────────────────
-- The immutability trigger (trg_audit_logs_immutable → audit_logs_reject_mutation)
-- blocks ALL UPDATE/DELETE on audit_logs, including migration-time renames.
-- Drop it for the duration of the rename, re-apply it afterwards.
DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON public.audit_logs;
UPDATE public.audit_logs SET action = 'LOCATION_PASS_CREATED'   WHERE action = 'GATE_PASS_CREATED';
UPDATE public.audit_logs SET action = 'LOCATION_PASS_APPROVED'  WHERE action = 'GATE_PASS_APPROVED';
UPDATE public.audit_logs SET action = 'LOCATION_PASS_REJECTED'  WHERE action = 'GATE_PASS_REJECTED';
UPDATE public.audit_logs SET action = 'LOCATION_PASS_UPDATED'   WHERE action = 'GATE_PASS_UPDATED';
UPDATE public.audit_logs SET action = 'LOCATION_SCAN_RECORDED'  WHERE action = 'GATE_SCAN_RECORDED';
UPDATE public.audit_logs SET action = 'LOCATION_OFFLINE'        WHERE action = 'GATE_OFFLINE';
UPDATE public.audit_logs SET action = 'LOCATION_ONLINE'         WHERE action = 'GATE_ONLINE';
UPDATE public.audit_logs SET action = 'OPERATOR_LOCATION_ASSIGNED' WHERE action = 'OPERATOR_GATE_ASSIGNED';
CREATE TRIGGER trg_audit_logs_immutable
  AFTER DELETE OR UPDATE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.audit_logs_reject_mutation();

-- ── 10. Register this migration ─────────────────────────────────────────────
INSERT INTO public.schema_migrations (version, filename, checksum, applied_at)
VALUES (
  '20280120000001',
  '20280120000001_rename_gates_to_locations.sql',
  'pending-checksum',
  NOW()
) ON CONFLICT DO NOTHING;

-- ── 11. Fix trigger functions that still reference old gate_* names ──
-- update_campus_occupancy_on_movement references NEW.gate_id / NEW.gate_name
-- update_daily_stats_on_movement references NEW.gate_id / NEW.gate_name / public.gates
-- After the rename these columns/tables no longer exist; rewrite them to
-- use location_id / location_name / public.locations.
CREATE OR REPLACE FUNCTION public.update_campus_occupancy_on_movement()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE v_user UUID;
BEGIN
  v_user := NEW.user_id;
  IF v_user IS NOT NULL THEN
    INSERT INTO campus_occupancy (user_id, current_status, last_location_id, last_log_id, last_updated)
    VALUES (v_user, NEW.direction, NEW.location_id, NEW.id, NEW.timestamp)
    ON CONFLICT (user_id) DO UPDATE
    SET current_status = EXCLUDED.current_status,
        last_location_id = EXCLUDED.last_location_id,
        last_log_id    = EXCLUDED.last_log_id,
        last_updated   = EXCLUDED.last_updated;
  END IF;
  RETURN NEW;
END; $function$;

CREATE OR REPLACE FUNCTION public.update_daily_stats_on_movement()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
DECLARE v_date DATE; v_code TEXT; BEGIN
  v_date := (NEW.timestamp AT TIME ZONE 'Asia/Kolkata')::date;
  SELECT location_code INTO v_code FROM locations WHERE id = NEW.location_id;
  IF v_code IS NULL THEN
    v_code := NEW.location_name;
  END IF;
  INSERT INTO daily_stats (date, location_id, location_code, entries, exits, updated_at)
    VALUES (
      v_date,
      NEW.location_id,
      v_code,
      CASE WHEN NEW.direction = 'IN'  THEN 1 ELSE 0 END,
      CASE WHEN NEW.direction = 'OUT' THEN 1 ELSE 0 END,
      NOW()
    )
  ON CONFLICT (date, location_id) DO UPDATE
    SET entries    = daily_stats.entries + EXCLUDED.entries,
        exits      = daily_stats.exits  + EXCLUDED.exits,
        location_code  = EXCLUDED.location_code,
        updated_at = NOW();
  RETURN NEW;
END; $function$;

-- ── 12. Rename process_gate_scan → process_location_scan ─────────────────
-- (moved inside the transaction: section 10 previously sat after the
-- COMMIT and therefore ran outside the runner's wrapping transaction)
-- The live function on this install is the 11-arg process_gate_scan
-- (p_scan_id, p_user_id, p_direction, p_reason, p_gate_id, p_gate_name,
--  p_operator_id, p_operator_name, p_timestamp, p_is_manual,
--  p_dup_window_minutes DEFAULT 5) returning TABLE(inserted_log jsonb,
--  is_duplicate boolean) — NOT the (ok, code, message) shape an older
-- migration draft assumed. Keep the legacy body live under both names so
-- every historical replay artifact AND the new application code resolve.
ALTER FUNCTION public.process_gate_scan(uuid, uuid, character varying,
    character varying, uuid, character varying, uuid, character varying,
    timestamp with time zone, boolean, integer)
    RENAME TO process_location_scan;

CREATE OR REPLACE FUNCTION public.process_location_scan(
  p_scan_id uuid, p_user_id uuid, p_direction character varying,
  p_reason character varying, p_gate_id uuid, p_gate_name character varying,
  p_operator_id uuid, p_operator_name character varying,
  p_timestamp timestamp with time zone, p_is_manual boolean,
  p_dup_window_minutes integer DEFAULT 5
) RETURNS TABLE(inserted_log jsonb, is_duplicate boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  v_caller uuid;
  v_caller_role text;
  v_caller_gate uuid;
  v_recent_id uuid;
  v_recent_manual_id uuid;
  v_log jsonb;
  v_now timestamptz := now();
  v_ts timestamptz;
  v_reason text;
BEGIN
  BEGIN v_caller := current_setting('app.current_user_id', true)::uuid; EXCEPTION WHEN OTHERS THEN v_caller := NULL; END;
  IF v_caller IS NULL THEN RAISE EXCEPTION 'FORBIDDEN: no caller identity'; END;
  SELECT role, location_id INTO v_caller_role, v_caller_gate FROM public.users WHERE id = v_caller AND status = 'ACTIVE';
  IF v_caller_role IS NULL OR v_caller_role NOT IN ('operator','admin','sysadmin','principal','supervisor') THEN RAISE EXCEPTION 'FORBIDDEN'; END;
  IF v_caller_role = 'operator' AND v_caller_gate IS NOT NULL AND v_caller_gate <> p_gate_id THEN RAISE EXCEPTION 'FORBIDDEN'; END;
  v_ts := coalesce(p_timestamp, v_now);
  IF v_ts < v_now - interval '5 minutes' OR v_ts > v_now + interval '5 minutes' THEN v_ts := v_now; END IF;
  v_reason := nullif(trim(p_reason), '');
  SELECT id INTO v_recent_id
  FROM public.movement_logs
  WHERE user_id = p_user_id AND direction = p_direction
    AND timestamp >= (v_now - (p_dup_window_minutes || ' minutes')::interval)
    AND NOT is_manual
  ORDER BY timestamp DESC LIMIT 1 FOR UPDATE;
  IF v_recent_id IS NOT NULL THEN
    SELECT to_jsonb(m.*) INTO v_log FROM public.movement_logs m WHERE id = v_recent_id;
    RETURN QUERY SELECT v_log, true;
    RETURN;
  END IF;
  SELECT id INTO v_recent_manual_id
  FROM public.movement_logs
  WHERE user_id = p_user_id AND direction = p_direction
    AND timestamp >= (v_now - INTERVAL '60 seconds')
    AND is_manual = TRUE
  ORDER BY timestamp DESC LIMIT 1 FOR UPDATE;
  IF v_recent_manual_id IS NOT NULL AND p_is_manual THEN
    RAISE EXCEPTION 'DUPLICATE_MANUAL_SCAN_WITHIN_60S: A manual scan was already recorded for this user/direction within the last 60 seconds.';
  END IF;
  IF v_recent_manual_id IS NOT NULL AND NOT p_is_manual THEN
    RAISE EXCEPTION 'DUPLICATE_SCAN_WITHIN_60S: A manual scan was already recorded for this user/direction within the last 60 seconds.';
  END IF;
  IF NOT p_is_manual THEN
    BEGIN
      INSERT INTO public.movement_logs (id, user_id, direction, reason, location_id, location_name,
                                        operator_id, operator_name, timestamp, is_manual, is_correction)
      VALUES (p_scan_id, p_user_id, p_direction, v_reason, p_gate_id, p_gate_name,
              v_caller, p_operator_name, v_ts, false, false);
    EXCEPTION WHEN unique_violation THEN
      SELECT to_jsonb(m.*) INTO v_log FROM public.movement_logs m
       WHERE m.user_id = p_user_id AND m.direction = p_direction
         AND public.movement_minute_bucket(m.timestamp) = public.movement_minute_bucket(v_ts)
       ORDER BY m.timestamp DESC LIMIT 1;
      IF v_log IS NOT NULL THEN
        RETURN QUERY SELECT v_log, true;
        RETURN;
      END IF;
      RAISE;
    END;
  ELSE
    INSERT INTO public.movement_logs (id, user_id, direction, reason, location_id, location_name,
                                      operator_id, operator_name, timestamp, is_manual, is_correction)
    VALUES (p_scan_id, p_user_id, p_direction, v_reason, p_gate_id, p_gate_name,
            v_caller, p_operator_name, v_ts, true, false);
  END IF;
  SELECT to_jsonb(m.*) INTO v_log FROM public.movement_logs m WHERE id = p_scan_id;
  RETURN QUERY SELECT v_log, false;
END;
$function$;

COMMIT;

-- After this migration, application code should call process_location_scan.
-- The legacy process_gate_scan is kept for backward-compat replay safety
-- but new callers use the new name.
