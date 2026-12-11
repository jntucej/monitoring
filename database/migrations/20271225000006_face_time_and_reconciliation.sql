-- 20271225000006_face_time_and_reconciliation.sql
-- Unified People Face-Time & Presence-vs-Attendance Reconciliation engine.
-- All thresholds/targets live in config (catalog), never hardcoded in code.

CREATE TABLE IF NOT EXISTS public.daily_face_time_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id text NOT NULL DEFAULT 'cej',
  person_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  candidate_type text NOT NULL CHECK (candidate_type IN ('STUDENT','FACULTY','STAFF','WORKER','OPERATOR')),
  staff_category text,
  department_code text,
  ledger_date date NOT NULL,
  first_in_at timestamptz,
  last_out_at timestamptz,
  current_presence_state text NOT NULL DEFAULT 'OFF_CAMPUS'
    CHECK (current_presence_state IN ('IN_CAMPUS','OFF_CAMPUS','ON_PASS','UNMATCHED_PUNCH')),
  gross_dwell_mins integer NOT NULL DEFAULT 0,
  approved_pass_out_mins integer NOT NULL DEFAULT 0,
  net_face_time_mins integer NOT NULL DEFAULT 0,
  expected_target_mins integer,
  weekly_face_time_mins integer NOT NULL DEFAULT 0,
  compliance_state text NOT NULL DEFAULT 'ABSENT'
    CHECK (compliance_state IN ('ON_TRACK','LATE_IN','EARLY_OUT','SHORT_HOURS','ABSENT','UNMATCHED_PUNCH')),
  last_gate_id text,
  last_punch_at timestamptz,
  policy_version_id text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT daily_face_time_ledger_unique UNIQUE (tenant_id, person_id, ledger_date)
);
CREATE INDEX IF NOT EXISTS idx_dft_person_date ON public.daily_face_time_ledger(person_id, ledger_date);
CREATE INDEX IF NOT EXISTS idx_dft_dept ON public.daily_face_time_ledger(department_code, ledger_date);

CREATE TABLE IF NOT EXISTS public.presence_reconciliation_flags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id text NOT NULL DEFAULT 'cej',
  person_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  candidate_type text NOT NULL,
  department_code text,
  flag_date date NOT NULL,
  anomaly_type text NOT NULL CHECK (anomaly_type IN (
    'ON_CAMPUS_BUNKING','PROXY_RISK','UNAPPROVED_MIDDAY_EXIT','LATE_CHECKIN',
    'SHORT_SHIFT','UNCOVERED_POST','UNMATCHED_PUNCH')),
  severity text NOT NULL DEFAULT 'MEDIUM' CHECK (severity IN ('LOW','MEDIUM','HIGH','CRITICAL')),
  evidence_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','FORWARDED','RESOLVED','DISMISSED')),
  assigned_role text,
  deadline_watch_id uuid,
  resolved_by uuid REFERENCES public.users(id),
  resolution_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz
);
CREATE INDEX IF NOT EXISTS idx_flags_status ON public.presence_reconciliation_flags(status, flag_date);
CREATE INDEX IF NOT EXISTS idx_flags_person ON public.presence_reconciliation_flags(person_id, flag_date);

CREATE TABLE IF NOT EXISTS public.guard_post_coverage_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id text NOT NULL DEFAULT 'cej',
  gate_id text NOT NULL,
  shift_id uuid,
  operator_id uuid REFERENCES public.users(id),
  scheduled_start timestamptz NOT NULL,
  scheduled_end timestamptz NOT NULL,
  actual_check_in timestamptz,
  actual_check_out timestamptz,
  covered_mins integer NOT NULL DEFAULT 0,
  uncovered_mins integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'UNCOVERED' CHECK (status IN ('COVERED','LATE','UNCOVERED','HANDED_OVER')),
  CONSTRAINT guard_post_coverage_unique UNIQUE (tenant_id, gate_id, shift_id, scheduled_start)
);
CREATE INDEX IF NOT EXISTS idx_guard_gate_start ON public.guard_post_coverage_logs(gate_id, scheduled_start);

-- RLS: deny-by-default; API layer enforces RBAC + department scoping.
ALTER TABLE public.daily_face_time_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.presence_reconciliation_flags ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guard_post_coverage_logs ENABLE ROW LEVEL SECURITY;

COMMENT ON TABLE public.daily_face_time_ledger IS 'One row per candidate per day: net face time (gross dwell minus approved pass-outs) vs catalog target.';
COMMENT ON TABLE public.presence_reconciliation_flags IS 'Cross-reconciliation anomalies (bunking, proxy risk, short shift, uncovered post, unmatched punch).';
COMMENT ON TABLE public.guard_post_coverage_logs IS 'Guard/operator post coverage: scheduled vs actual terminal check-ins.';
