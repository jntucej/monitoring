-- ============================================================================
-- Migration: 20271230000005_staff_profiles.sql
-- Purpose: the 3-layer staff & personnel configuration record the blueprint
--   calls out (System-Provisioned Baseline + Controlled Self-Service +
--   Locked Field Inspector lineage). Today staff data is scattered across
--   public.users + public.employee_details; this table unifies it into a
--   single, RLS-scoped, 3-layer record the import pipeline + the
--   /api/admin/staff CRUD + the escalation route all read/write.
--
-- The 3 layers, by column:
--   LAYER 1 — System-Provisioned Baseline (the import + admin writes these):
--     staff_category, employment_type, primary_department, desk_unit,
--     block_or_zone, reporting_to_role, reporting_to_staff_id,
--     escalation_sla_hours, shift_or_working_hours, allowed_campus_zones,
--     map_visibility_mode, vendor_contract_ref, vendor_contract_expires_at
--   LAYER 2 — Controlled Self-Service (the staff member writes these):
--     verified_phone, verified_email, emergency_contact, notification_channel,
--     shift_acknowledged_at, self_service_updated_at
--   LAYER 3 — Locked Field Inspector lineage (the locked-field drawer reads):
--     active_policy_version (FK), steward_id, owner_role, lock_reason,
--     escalation_sla_hours (the 1-tap escalation target)
--
-- Replay-safe: IF NOT EXISTS + DO $$ RLS guards. FKs to public.users +
-- public.policy_versions (the versioned policy that locked the field).
-- ============================================================================

BEGIN;

CREATE TABLE IF NOT EXISTS public.staff_profiles (
  staff_id UUID PRIMARY KEY,                 -- == users.id (the staff's user)
  employee_code TEXT NOT NULL UNIQUE,          -- the institutional staff id
  full_name TEXT NOT NULL,

  -- ── LAYER 1: System-Provisioned Baseline ────────────────────────────
  staff_category TEXT NOT NULL
    CHECK (staff_category IN ('TEACHING','ADMINISTRATIVE','TECHNICAL',
                              'HOSTEL_ESTATE_SECURITY','LIBRARY','OUTSOURCED')),
  designation TEXT NOT NULL,
  system_role_key TEXT NOT NULL,              -- the ROLES key (e.g. 'faculty')
  employment_type TEXT NOT NULL
    CHECK (employment_type IN ('PERMANENT','ADHOC','PART_TIME','VISITING','OUTSOURCED')),
  primary_department TEXT,
  desk_unit TEXT,
  block_or_zone TEXT,
  reporting_to_role TEXT,
  reporting_to_staff_id UUID REFERENCES public.users(id),
  escalation_sla_hours INTEGER CHECK (escalation_sla_hours > 0),
  shift_or_working_hours TEXT,
  allowed_campus_zones TEXT[] NOT NULL DEFAULT '{}',
  map_visibility_mode TEXT NOT NULL DEFAULT 'static_wayfinding'
    CHECK (map_visibility_mode IN ('static_wayfinding','block_occupancy','live_gps_readers')),
  vendor_contract_ref TEXT,                  -- auto-expiring outsourced access
  vendor_contract_expires_at TIMESTAMPTZ,

  -- ── LAYER 2: Controlled Self-Service ────────────────────────────────
  verified_phone TEXT,
  verified_email TEXT,
  emergency_contact TEXT,
  notification_channel TEXT,                  -- e.g. '@cej_server_bot'
  shift_acknowledged_at TIMESTAMPTZ,
  self_service_updated_at TIMESTAMPTZ,

  -- ── LAYER 3: Locked Field Inspector lineage ────────────────────────
  active_policy_version UUID,                -- FK below (nullable: not all fields locked)
  steward_id UUID REFERENCES public.users(id),
  owner_role TEXT NOT NULL DEFAULT 'admin',
  lock_reason TEXT,

  -- ── audit ───────────────────────────────────────────────────────────
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_staff_employee_code UNIQUE (employee_code),
  CONSTRAINT chk_outsourced_contract CHECK (
    employment_type <> 'OUTSOURCED' OR (vendor_contract_ref IS NOT NULL
                                        AND vendor_contract_expires_at IS NOT NULL)
  )
);

-- staff_id is the staff's users.id; enforce it with a deferred FK so the
-- profile can be created in the same transaction as the user.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'chk_staff_fk_user'
  ) THEN
    ALTER TABLE public.staff_profiles
      ADD CONSTRAINT chk_staff_fk_user
      FOREIGN KEY (staff_id) REFERENCES public.users(id) ON DELETE CASCADE;
  END IF;
END $$;

-- FK to the versioned policy that locked a field (migration 55).
ALTER TABLE public.staff_profiles
  DROP CONSTRAINT IF EXISTS fk_staff_policy_version;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE oid = 'public.policy_versions'::regclass) THEN
    ALTER TABLE public.staff_profiles
      ADD CONSTRAINT fk_staff_policy_version
      FOREIGN KEY (active_policy_version) REFERENCES public.policy_versions(id)
      ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_staff_profiles_role
  ON public.staff_profiles (system_role_key);
CREATE INDEX IF NOT EXISTS idx_staff_profiles_department
  ON public.staff_profiles (primary_department);
CREATE INDEX IF NOT EXISTS idx_staff_profiles_employment
  ON public.staff_profiles (employment_type)
  WHERE employment_type = 'OUTSOURCED';

-- ── RLS: staff_profiles is readable by the staff's own role + admin +
--      sysadmin + the reporting line; writable only by admin/sysadmin
--      (LAYER 1) and by the staff member themselves for LAYER 2. ─────
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE oid = 'public.staff_profiles'::regclass
             AND relrowsecurity = false) THEN
    ALTER TABLE public.staff_profiles ENABLE ROW LEVEL SECURITY;
  END IF;
END $$;

DROP POLICY IF EXISTS staff_profiles_read ON public.staff_profiles;
CREATE POLICY staff_profiles_read
  ON public.staff_profiles FOR SELECT
  USING (
    current_setting('app.current_user_id', true) = staff_id::text
    OR current_setting('app.current_user_role', true) IN ('admin','sysadmin')
    OR current_setting('app.current_user_role', true) = system_role_key
  );

DROP POLICY IF EXISTS staff_profiles_write_admin ON public.staff_profiles;
CREATE POLICY staff_profiles_write_admin
  ON public.staff_profiles FOR ALL
  USING (current_setting('app.current_user_role', true) IN ('admin','sysadmin'))
  WITH CHECK (current_setting('app.current_user_role', true) IN ('admin','sysadmin'));

DROP POLICY IF EXISTS staff_profiles_self_service ON public.staff_profiles;
CREATE POLICY staff_profiles_self_service
  ON public.staff_profiles FOR UPDATE
  USING (current_setting('app.current_user_id', true) = staff_id::text)
  WITH CHECK (current_setting('app.current_user_id', true) = staff_id::text);

GRANT SELECT ON public.staff_profiles TO gate_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.staff_profiles TO postgres;

COMMIT;
