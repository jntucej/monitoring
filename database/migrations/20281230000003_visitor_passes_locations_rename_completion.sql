-- ============================================================================
-- Migration: 20281230000003_visitor_passes_locations_rename_completion
-- Purpose: finish the 20280120 gates→locations rename for the visitor
--          day-pass subsystem (audit findings F-P1-01 + GATE-03):
--
--   1. visitor_passes was SKIPPED by the rename migration — its FK column
--      is still `gate_id` while src/lib/visitor-pass.ts queries
--      `location_id` on every statement → the whole subsystem fails at
--      the SQL layer on a migrated DB.
--   2. `location_visitor_token_pools` has NO DDL anywhere; the code
--      (visitor-pass.ts:170-230, 536-552) reads/writes it, while the
--      legacy `gate_visitor_token_pools` (20280101000001) is what the
--      rename migration's skipped EXCEPTION block refers to.
--   3. `device_user_mappings` (GATE-03) — the biometric device-push path
--      (src/app/api/gate/device-push/route.ts:65) maps device serials to
--      users; it has no DDL in any migration or schema.sql.
--
-- Idempotent and additive; legacy tables are left in place (no data
-- destruction).
-- ============================================================================

BEGIN;

-- ── 1. visitor_passes: complete the rename ──────────────────────────────
ALTER TABLE public.visitor_passes
  ADD COLUMN IF NOT EXISTS location_id UUID REFERENCES public.locations(id) ON DELETE CASCADE;

-- Carry forward any pre-rename rows (FK now dangling after the table
-- rename is allowed — references still resolve by id value).
UPDATE public.visitor_passes
   SET location_id = gate_id
 WHERE location_id IS NULL AND gate_id IS NOT NULL;

-- Enforce NOT NULL only when the table is actually populated with the new
-- shape (a pre-rename drifted table may still hold legacy rows that the
-- backfill above could not resolve).
DO $$
DECLARE n INTEGER;
BEGIN
  SELECT COUNT(*) INTO n FROM public.visitor_passes WHERE location_id IS NULL;
  IF n = 0 THEN
    ALTER TABLE public.visitor_passes ALTER COLUMN location_id SET NOT NULL;
  ELSE
    RAISE NOTICE '% visitor_passes rows still have NULL location_id — NOT NULL deferred', n;
  END IF;
END $$;

-- Drop the legacy column (its FK dies with it). IF EXISTS: a fresh
-- post-migration table may never have had gate_id.
-- The vp_select_staff RLS policy still references gate_id; recreate it on
-- location_id first so the column drop is not blocked.
DROP POLICY IF EXISTS vp_select_staff ON public.visitor_passes;
CREATE POLICY vp_select_staff ON public.visitor_passes
  FOR SELECT TO authenticated
  USING (
    is_sysadmin(current_setting('app.current_user_id', true)::uuid)
    OR is_admin(current_setting('app.current_user_id', true)::uuid)
    OR is_operator(current_setting('app.current_user_id', true)::uuid)
      AND location_id = (SELECT location_id FROM public.users WHERE id = current_setting('app.current_user_id', true)::uuid)
    OR (SELECT role FROM public.users WHERE id = current_setting('app.current_user_id', true)::uuid) = 'supervisor'
  );
ALTER TABLE public.visitor_passes DROP COLUMN IF EXISTS gate_id;

-- ── 2. location_visitor_token_pools: the code's table, with DDL ────────
-- Mirrors the 20280101 gate_visitor_token_pools shape with the renamed
-- column; legacy table intentionally kept (read-only twin, no code path
-- should reach it anymore).
CREATE TABLE IF NOT EXISTS public.location_visitor_token_pools (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id UUID NOT NULL UNIQUE REFERENCES public.locations(id) ON DELETE CASCADE,
  daily_limit INTEGER NOT NULL DEFAULT 50,
  issued_today INTEGER NOT NULL DEFAULT 0,
  reset_date  DATE NOT NULL DEFAULT CURRENT_DATE,
  created_by  UUID REFERENCES public.users(id) ON DELETE SET NULL,
  updated_by  UUID REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS location_visitor_token_pools_location_idx
  ON public.location_visitor_token_pools (location_id);

-- Carry over existing pool rows (gate→locations ids are 1:1 across the
-- rename; ON CONFLICT guards the idempotent re-run).
DO $$
BEGIN
  INSERT INTO public.location_visitor_token_pools
    (id, location_id, daily_limit, issued_today, reset_date, created_by, updated_by, updated_at)
  SELECT id, location_id, daily_limit, issued_today, reset_date, created_by, updated_by, updated_at
    FROM public.gate_visitor_token_pools
  ON CONFLICT (id) DO NOTHING;
EXCEPTION WHEN undefined_table THEN
  RAISE NOTICE 'gate_visitor_token_pools absent — no pool rows to migrate';
END $$;

ALTER TABLE public.location_visitor_token_pools ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS location_visitor_token_pools_service_all ON public.location_visitor_token_pools;
CREATE POLICY location_visitor_token_pools_service_all
  ON public.location_visitor_token_pools FOR ALL TO service_role
  USING (true) WITH CHECK (true);

-- ── 3. device_user_mappings: DDL for the biometric push path (GATE-03) ──
-- One row per (device, mapped-person). The device-push route resolves
-- `device_serial + device_user_id` → `user_id`; active flag supports
-- de-mapping without deleting history.
CREATE TABLE IF NOT EXISTS public.device_user_mappings (
  id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_serial  TEXT NOT NULL,
  device_user_id TEXT NOT NULL,          -- biometric template / device-side id
  user_id        UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  created_by     UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (device_serial, device_user_id)
);

CREATE INDEX IF NOT EXISTS device_user_mappings_serial_active_idx
  ON public.device_user_mappings (device_serial, is_active);

ALTER TABLE public.device_user_mappings ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS device_user_mappings_service_all ON public.device_user_mappings;
CREATE POLICY device_user_mappings_service_all
  ON public.device_user_mappings FOR ALL TO service_role
  USING (true) WITH CHECK (true);
DROP POLICY IF EXISTS device_user_mappings_operator_read ON public.device_user_mappings;
CREATE POLICY device_user_mappings_operator_read
  ON public.device_user_mappings FOR SELECT TO authenticated
  USING (true);

COMMIT;
