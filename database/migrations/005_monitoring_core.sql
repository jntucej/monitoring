-- 005_monitoring_core.sql
-- Pruned 20-route Monitoring Core: terminal heartbeats, extended anomalies,
-- emergency muster roll. Idempotent (CREATE TABLE IF NOT EXISTS + ADD COLUMN IF NOT EXISTS).
--
-- NOTE: this file is named 005_ because 003 and 004 already exist
-- (003_face_time_and_reconciliation.sql + 004_presence_and_dynamic_taxonomy.sql).
-- The prompt asked for "003_monitoring_core.sql"; that number is taken.

-- 1) Terminal heartbeats (H0201 hardware status).
CREATE TABLE IF NOT EXISTS public.terminal_heartbeats (
  device_id text PRIMARY KEY,
  gate_id text,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  offline_buffer_depth integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'ONLINE' CHECK (status IN ('ONLINE','DEGRADED','OFFLINE')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_terminal_hb_status ON public.terminal_heartbeats(status);
CREATE INDEX IF NOT EXISTS idx_terminal_hb_gate ON public.terminal_heartbeats(gate_id, last_seen_at DESC);

-- 2) Extend presence_reconciliation_flags with the new anomaly types
--    required by the monitoring core. Backward-compatible.
ALTER TABLE public.presence_reconciliation_flags ADD COLUMN IF NOT EXISTS anomaly_kind text NOT NULL DEFAULT 'GENERAL';
ALTER TABLE public.presence_reconciliation_flags DROP CONSTRAINT IF EXISTS presence_reconciliation_flags_anomaly_type_check;
ALTER TABLE public.presence_reconciliation_flags
  ADD CONSTRAINT presence_reconciliation_flags_anomaly_type_check CHECK (
    anomaly_type IN (
      'ON_CAMPUS_BUNKING','PROXY_RISK','UNAPPROVED_MIDDAY_EXIT','LATE_CHECKIN',
      'SHORT_SHIFT','UNCOVERED_POST','UNMATCHED_PUNCH','UNCATEGORIZED_ACTIVE_PUNCH',
      'IMPOSSIBLE_TRAVEL','TAILGATING_UNMATCHED','CURFEW_OVERDUE','VISITOR_OVERSTAY',
      'UNCOVERED_GATE_POST','TERMINAL_OFFLINE'
    ));

-- 3) Emergency muster roll (one event + per-person snapshot).
CREATE TABLE IF NOT EXISTS public.muster_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id text NOT NULL DEFAULT 'cej',
  scope_type text NOT NULL CHECK (scope_type IN ('ALL_CAMPUS','BUILDING','HOSTEL_BLOCK')),
  scope_ref text,
  initiated_by uuid NOT NULL REFERENCES public.users(id),
  reason text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','ALL_CLEAR')),
  total_present_snapshot integer NOT NULL DEFAULT 0,
  safe_count integer NOT NULL DEFAULT 0,
  needs_assistance_count integer NOT NULL DEFAULT 0,
  started_at timestamptz NOT NULL DEFAULT now(),
  closed_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_muster_events_active ON public.muster_events(status, started_at DESC);

CREATE TABLE IF NOT EXISTS public.muster_roll_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  muster_id uuid NOT NULL REFERENCES public.muster_events(id) ON DELETE CASCADE,
  person_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  is_categorized boolean NOT NULL DEFAULT false,
  taxonomy_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'UNACCOUNTED' CHECK (status IN ('UNACCOUNTED','SAFE','NEEDS_ASSISTANCE')),
  assembly_point text,
  checked_by uuid,
  checked_at timestamptz,
  UNIQUE (muster_id, person_id)
);
CREATE INDEX IF NOT EXISTS idx_muster_entries_muster ON public.muster_roll_entries(muster_id, status);
CREATE INDEX IF NOT EXISTS idx_muster_entries_person ON public.muster_roll_entries(person_id);

-- 4) RLS deny-by-default; the API layer enforces RBAC.
ALTER TABLE public.terminal_heartbeats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.muster_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.muster_roll_entries ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.terminal_heartbeats IS 'H0201 gate-terminal uptime and offline buffer depth.';
COMMENT ON TABLE public.muster_events IS 'Emergency muster / lockdown events (ACTIVE until closed).';
COMMENT ON TABLE public.muster_roll_entries IS 'Snapshot of PRESENT people at muster start + live field check-off.';
