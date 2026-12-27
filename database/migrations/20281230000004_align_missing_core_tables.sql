-- ============================================================================
-- Migration: 20281230000004_align_missing_core_tables
-- Purpose: audit finding INTG-04/09 — seven tables backing live routes have
--          NO tracked DDL anywhere in the repo; they exist only in drifted
--          production databases. On a fresh install every route that reads
--          or writes them fails at the SQL layer. This migration supplies
--          the minimal reconciled DDL, column-for-column against the
--          observed code usage.
--
--          All statements are additive/idempotent (CREATE TABLE IF NOT
--          EXISTS / ADD COLUMN IF NOT EXISTS): on a drifted deployment the
--          tables already exist and nothing changes; on a fresh install
--          the code's exact contract is created.
--
--          NOTE: device_user_mappings + visitor_passes/location_visitor_
--          token_pools reconciliation lives in 20281230000003 (same audit
--          batch); it is intentionally not duplicated here.
-- ============================================================================

BEGIN;

-- ── 1. permissions — the modern workflow-ticket table (48 consumer files;
--      gate verify-pass consumption, pass creation, approval stages).
--      Column list = union of the INSERT at /api/permissions (route.ts:202)
--      and the consumption reads at /api/gate/verify-pass (used_at,
--      ticket_number, workflow_type, status, from_date/to_date, reason).
CREATE TABLE IF NOT EXISTS public.permissions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ticket_number    TEXT UNIQUE,
  workflow_type    TEXT NOT NULL,
  requester_user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  student_user_id  UUID REFERENCES public.users(id) ON DELETE SET NULL,
  current_stage    TEXT,
  status           TEXT NOT NULL DEFAULT 'PENDING',
  priority         TEXT,
  stage_history    JSONB NOT NULL DEFAULT '{}',
  document_required BOOLEAN NOT NULL DEFAULT FALSE,
  reason           TEXT,
  description      TEXT,
  from_date        DATE,
  to_date          DATE,
  hostel_scope     TEXT,
  branch           TEXT,
  routed_to_role   TEXT,
  sla_deadline     TIMESTAMPTZ,
  used_at          TIMESTAMPTZ,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS permissions_requester_status_idx
  ON public.permissions (requester_user_id, status);
CREATE INDEX IF NOT EXISTS permissions_student_workflow_idx
  ON public.permissions (student_user_id, workflow_type, status);
CREATE INDEX IF NOT EXISTS permissions_ticket_idx
  ON public.permissions (ticket_number);

-- ── 2. guardian_relations — guardian↔student link (pass-status guard at
--      /api/passes/[passId]/status:49).
CREATE TABLE IF NOT EXISTS public.guardian_relations (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  guardian_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  student_id  UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  relation    TEXT,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (guardian_id, student_id)
);

-- ── 3. student_guardians — the family-module twin (CSV export guard at
--      /api/family/export/csv:29).
CREATE TABLE IF NOT EXISTS public.student_guardians (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id  UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  guardian_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  relation    TEXT,
  status      TEXT NOT NULL DEFAULT 'active',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (student_id, guardian_id)
);

-- ── 4. location_devices — gate kiosk/face/thumbprint device registry
--      (hardware-health, gate/events, mess/serve, autopilot, replace).
CREATE TABLE IF NOT EXISTS public.location_devices (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  location_id       UUID REFERENCES public.locations(id) ON DELETE SET NULL,
  serial            TEXT NOT NULL UNIQUE,
  kind              TEXT NOT NULL,          -- 'face' | 'thumbprint' | 'kiosk' | …
  station_type      TEXT,
  counter_id        TEXT,
  status            TEXT NOT NULL DEFAULT 'active',  -- 'active' | 'retired'
  network_reachable BOOLEAN,
  last_heartbeat_at TIMESTAMPTZ,
  metadata          JSONB,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS location_devices_location_kind_idx
  ON public.location_devices (location_id, kind);

-- GATE-04 (audit): the original uq_gate_devices_gate_kind unique index on
-- (gate_id, kind) — renamed to (location_id, kind) by 20280120 — was never
-- partialized, so the device-replace flow (insert successor, retire old)
-- always violated it. Replace with a partial unique index that permits a
-- successor while an active device exists. On drifted deployments this
-- rewrites the live index (intended); on fresh installs it creates it.
DO $$
BEGIN
  -- Normalize whatever name the live index carries.
  IF EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'uq_gate_devices_gate_kind') THEN
    DROP INDEX public.uq_gate_devices_gate_kind;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'uq_location_devices_location_kind') THEN
    DROP INDEX public.uq_location_devices_location_kind;
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_location_devices_location_kind
  ON public.location_devices (location_id, kind)
  WHERE COALESCE(status, 'active') <> 'retired' AND location_id IS NOT NULL;

-- ── 5. timetable_slots — admin classroom-allocation matrix.
--      The code's ON CONFLICT clause (admin/timetable-slots:80) pins the
--      unique triple exactly.
CREATE TABLE IF NOT EXISTS public.timetable_slots (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_id  UUID,
  offering_id UUID,
  day_of_week TEXT,
  period_no   INTEGER,
  room_code   TEXT,
  is_active   BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (section_id, day_of_week, period_no)
);

-- ── 6. duty_roster — today's shift per user (traits/context:59; the
--      caller's own comment documents the missing table).
CREATE TABLE IF NOT EXISTS public.duty_roster (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  date       DATE NOT NULL,
  shift      TEXT,                            -- 'morning' | 'evening' | 'night'
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, date)
);

-- ── 7. system_config — key/value + JSONB config store (visitors/freeze
--      uses key/value/updated_at; five consumers read a `data` JSONB).
CREATE TABLE IF NOT EXISTS public.system_config (
  key        TEXT PRIMARY KEY,
  value      TEXT,
  data       JSONB,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMIT;
