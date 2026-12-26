-- Phase G — Device & CCTV registry tables.
-- Migration: 20261223000004_device_cctv_registry.sql
-- Unknown capability is reported as UNKNOWN — never ONLINE/SUPPORTED.
-- No face recognition as default. ONVIF Profile M only where justified.

-- 1. Device inventory (hardware registry). One row per physical device.
CREATE TABLE IF NOT EXISTS public.device_inventory (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id           TEXT UNIQUE NOT NULL,             -- stable external id (serial/MAC)
  device_type         TEXT NOT NULL
                      CHECK (device_type IN ('gate_reader','cctv_camera','nvr','kiosk')),
  manufacturer        TEXT,
  model               TEXT,
  firmware            TEXT,
  ip_address          TEXT,
  mac_address         TEXT,
  gate_id             UUID REFERENCES public.locations(id) ON DELETE SET NULL,
  direction_config    TEXT[] DEFAULT '{}'            -- e.g. {'IN'}, {'OUT'}, {'IN','OUT'}
                      CHECK (direction_config::text ~ '^\{.*\}$'),
  offline_buffering   BOOLEAN NOT NULL DEFAULT FALSE,
  registered_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  is_active           BOOLEAN NOT NULL DEFAULT TRUE,
  notes               TEXT
);
CREATE INDEX IF NOT EXISTS idx_device_inventory_type ON public.device_inventory(device_type);
CREATE INDEX IF NOT EXISTS idx_device_inventory_gate ON public.device_inventory(gate_id);

-- 2. Device capabilities. NULL means UNKNOWN (we never fabricate support).
CREATE TABLE IF NOT EXISTS public.device_capabilities (
  device_id           UUID PRIMARY KEY REFERENCES public.device_inventory(id) ON DELETE CASCADE,
  network_reachable   BOOLEAN NOT NULL DEFAULT FALSE,
  onvif_supported     BOOLEAN,                        -- NULL => UNKNOWN (cctv only)
  onvif_profile       TEXT,                           -- e.g. 'Profile M', 'Profile S'
  rtsp_available      BOOLEAN,                        -- NULL => UNKNOWN
  line_crossing_analytics BOOLEAN,                   -- NULL => UNKNOWN
  tamper_detection    BOOLEAN,                        -- NULL => UNKNOWN
  face_recognition    BOOLEAN NOT NULL DEFAULT FALSE, -- never ON by default
  discovered_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Device heartbeats / health snapshots (append-only).
CREATE TABLE IF NOT EXISTS public.device_heartbeats (
  id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id            UUID NOT NULL REFERENCES public.device_inventory(id) ON DELETE CASCADE,
  state                TEXT NOT NULL
                       CHECK (state IN ('online','offline','degraded','unknown','maintenance')),
  last_successful_event TIMESTAMPTZ,
  buffered_event_count INTEGER NOT NULL DEFAULT 0,
  network_reachable    BOOLEAN NOT NULL DEFAULT FALSE,
  recorded_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_device_heartbeats_device ON public.device_heartbeats(device_id, recorded_at DESC);

-- 4. CCTV-specific justification registry (ONVIF Profile M only where justified).
CREATE TABLE IF NOT EXISTS public.cctv_justification (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  device_id       UUID NOT NULL REFERENCES public.device_inventory(id) ON DELETE CASCADE,
  justification   TEXT NOT NULL,
  profile_m       BOOLEAN NOT NULL DEFAULT FALSE,
  approved_by     UUID REFERENCES public.users(id),
  approved_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- RLS (defense in depth) — service_role bypasses RLS for server-side writes.
ALTER TABLE public.device_inventory ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_capabilities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_heartbeats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cctv_justification ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='device_inventory' AND policyname='service_role_all_device_inventory') THEN
    CREATE POLICY "service_role_all_device_inventory" ON public.device_inventory FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='device_capabilities' AND policyname='service_role_all_device_capabilities') THEN
    CREATE POLICY "service_role_all_device_capabilities" ON public.device_capabilities FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='device_heartbeats' AND policyname='service_role_all_device_heartbeats') THEN
    CREATE POLICY "service_role_all_device_heartbeats" ON public.device_heartbeats FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='cctv_justification' AND policyname='service_role_all_cctv_justification') THEN
    CREATE POLICY "service_role_all_cctv_justification" ON public.cctv_justification FOR ALL TO service_role USING (true) WITH CHECK (true);
  END IF;
END $$;

-- Read policy for authenticated users (inventory is operational metadata, not PII).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='device_inventory' AND policyname='auth_read_device_inventory') THEN
    CREATE POLICY "auth_read_device_inventory" ON public.device_inventory FOR SELECT TO authenticated USING (true);
  END IF;
END $$;
