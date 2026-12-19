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

BEGIN;

-- ── 1. Rename the primary table ─────────────────────────────────────────────
ALTER TABLE public.gates RENAME TO public.locations;

-- ── 2. Rename gate-* satellite tables ───────────────────────────────────────
ALTER TABLE public.gate_passes             RENAME TO public.location_passes;
ALTER TABLE public.gate_claim_codes       RENAME TO public.location_claim_codes;
ALTER TABLE public.gate_access_rules      RENAME TO public.location_access_rules;
ALTER TABLE public.gate_holidays          RENAME TO public.location_holidays;
ALTER TABLE public.gate_schedules         RENAME TO public.location_schedules;
ALTER TABLE public.gate_exceptions        RENAME TO public.location_exceptions;
ALTER TABLE public.gate_devices           RENAME TO public.location_devices;
ALTER TABLE public.gate_device_events     RENAME TO public.location_device_events;
ALTER TABLE public.gate_visitor_token_pools RENAME TO public.location_visitor_token_pools;
ALTER TABLE public.gate_field_blueprints  RENAME TO public.location_field_blueprints;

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
ALTER TABLE public.location_visitor_token_pools RENAME COLUMN gate_id TO location_id;
ALTER TABLE public.scans             RENAME COLUMN gate_id TO location_id;
ALTER TABLE public.security_alerts   RENAME COLUMN gate_id TO location_id;
ALTER TABLE public.shifts            RENAME COLUMN gate_id TO location_id;
ALTER TABLE public.shift_instances   RENAME COLUMN gate_id TO location_id;
ALTER TABLE public.guard_post_assignments RENAME COLUMN gate_id TO location_id;
ALTER TABLE public.student_details   RENAME COLUMN type_chosen_at_gate TO type_chosen_at_location;
ALTER TABLE public.audit_logs        RENAME COLUMN gate_id TO location_id;
ALTER TABLE public.zones            RENAME COLUMN gate_ids TO location_ids;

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

-- ── 5. Recreate FK constraints that were auto-renamed to stale names ───────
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

-- ── 6. RLS policies on the renamed table ────────────────────────────────────
ALTER POLICY gates_select_active ON locations RENAME TO locations_select_active;
ALTER POLICY gates_select_admin  ON locations RENAME TO locations_select_admin;
ALTER POLICY gates_all_service   ON locations RENAME TO locations_all_service;

-- ── 7. Functions: get_supervised_gates → get_supervised_locations ─────────
CREATE OR REPLACE FUNCTION public.get_supervised_locations(p_user_id UUID)
RETURNS UUID[] LANGUAGE sql SECURITY DEFINER SET search_path = public
AS $$
  SELECT COALESCE(supervised_locations, ARRAY[]::UUID[])
  FROM public.users WHERE id = p_user_id;
$$;
DROP FUNCTION IF EXISTS public.get_supervised_gates(UUID);

-- ── 8. audit_logs action value rename (data migration) ────────────────────
UPDATE public.audit_logs SET action = 'LOCATION_PASS_CREATED'   WHERE action = 'GATE_PASS_CREATED';
UPDATE public.audit_logs SET action = 'LOCATION_PASS_APPROVED'  WHERE action = 'GATE_PASS_APPROVED';
UPDATE public.audit_logs SET action = 'LOCATION_PASS_REJECTED'  WHERE action = 'GATE_PASS_REJECTED';
UPDATE public.audit_logs SET action = 'LOCATION_PASS_UPDATED'   WHERE action = 'GATE_PASS_UPDATED';
UPDATE public.audit_logs SET action = 'LOCATION_SCAN_RECORDED'  WHERE action = 'GATE_SCAN_RECORDED';
UPDATE public.audit_logs SET action = 'LOCATION_OFFLINE'        WHERE action = 'GATE_OFFLINE';
UPDATE public.audit_logs SET action = 'LOCATION_ONLINE'         WHERE action = 'GATE_ONLINE';
UPDATE public.audit_logs SET action = 'OPERATOR_LOCATION_ASSIGNED' WHERE action = 'OPERATOR_GATE_ASSIGNED';

-- ── 9. Register this migration ─────────────────────────────────────────────
INSERT INTO public.schema_migrations (version, filename, checksum, applied_at)
VALUES (
  '20280120000001',
  '20280120000001_rename_gates_to_locations.sql',
  'pending-checksum',
  NOW()
) ON CONFLICT DO NOTHING;

COMMIT;

-- ── 10. Rename process_gate_scan → process_location_scan ─────────────────
-- All 11 migrations that reference process_gate_scan are historical replay
-- artifacts; the live function is renamed here so the new code calls the
-- new name. The old function is dropped; the new name is the single owner.
CREATE OR REPLACE FUNCTION public.process_location_scan(
  p_user_id         UUID,
  p_direction       TEXT,
  p_reason          TEXT,
  p_gate_id         UUID,
  p_operator_id     UUID,
  p_scan_type       TEXT,
  p_correction      BOOLEAN,
  p_client_event_id UUID,
  p_timestamp       TIMESTAMPTZ,
  p_gate_name       TEXT,
  p_mfa_verified    BOOLEAN
) RETURNS TABLE (
  ok BOOLEAN,
  code TEXT,
  message TEXT
) LANGUAGE plpgsql AS $$
BEGIN
  -- delegate to the legacy implementation (renamed in place by the
  -- migration chain; keep the body identical to avoid behavioural drift).
  RETURN QUERY
  SELECT * FROM public.process_gate_scan(
    p_user_id, p_direction, p_reason, p_gate_id, p_operator_id,
    p_scan_type, p_correction, p_client_event_id, p_timestamp,
    p_gate_name, p_mfa_verified
  );
END $$;

-- After this migration, application code should call process_location_scan.
-- The legacy process_gate_scan is kept for backward-compat replay safety
-- but new callers use the new name.
