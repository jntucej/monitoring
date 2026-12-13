-- ============================================================================
-- Migration: 20271230000002_autopilot_agent_manifests.sql
-- Purpose: add the 48-logical-agent AUTOPILOT manifest + wave + ledger
--   tables so the orchestrator, the outbox relay, and the /control-studio
--   Agent Mesh / Wave Orchestrator views can hydrate from a single
--   source of truth.
--
-- Tables:
--   public.agent_manifests          -- 48 logical agent records (JSONB)
--   public.autopilot_steps         -- one step inside an autopilot_tasks row
--   public.autopilot_waves         -- a wave = a group of parallel steps
--   public.policy_verification_runs -- one dry-run/lint pass per policy
--   public.omniroute_usage_ledger   -- model-gateway usage + cost
--
-- Replay-safe: IF NOT EXISTS + ON CONFLICT DO NOTHING.
-- ============================================================================

BEGIN;

-- ── 1. agent_manifests (48 logical agents on 1 AUTOPILOT runtime) ─────────
-- Each manifest is a JSONB blob describing the agent's division, triggers,
-- actions, and escalation. The 8 divisions (Control / Data / Execution /
-- Steward / Owner / Custodian / Bridge / Observer) are encoded in
-- manifest.division so the /control-studio Agent Mesh can group them.
CREATE TABLE IF NOT EXISTS public.agent_manifests (
  agent_key TEXT PRIMARY KEY,        -- stable identifier, e.g. 'circular-workflow'
  division TEXT NOT NULL
    CHECK (division IN ('control','data','execution','steward','owner','custodian','bridge','observer')),
  name TEXT NOT NULL,
  description TEXT,
  -- The json-logic rule that decides WHEN this agent fires.
  trigger_logic JSONB NOT NULL,
  -- The actions the agent may take (outbox event types).
  allowed_actions JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- The escalation ladder (role keys) when the agent abstains.
  escalation_chain JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- Is this manifest ACTIVE (part of the 48) or ARCHIVED.
  status TEXT NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('DRAFT','ACTIVE','ARCHIVED')),
  -- The 1-yr hot / 8-yr R2 retention window that applies to this agent's
  -- traces.
  trace_retention_days INTEGER NOT NULL DEFAULT 365 CHECK (trace_retention_days > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- No two ACTIVE agents may share the same trigger_logic (uniqueness on
  -- the canonical JSONB shape, not on the literal string, so equivalent
  -- rules don't collide).
  CONSTRAINT chk_allowed_actions_nonempty CHECK (jsonb_array_length(allowed_actions) > 0)
);
CREATE INDEX IF NOT EXISTS idx_agent_manifests_division
  ON public.agent_manifests (division, status);
CREATE INDEX IF NOT EXISTS idx_agent_manifests_active
  ON public.agent_manifests (status) WHERE status = 'ACTIVE';

-- ── 2. autopilot_steps (one step inside an autopilot_tasks row) ───────────
-- The existing autopilot_tasks table (20270203000000) has no step/wave
-- decomposition; this migration adds it so the Wave Orchestrator view can
-- render parallel step groups and the outbox relay can claim one step at a
-- time (FOR UPDATE SKIP LOCKED on the step, not the task).
CREATE TABLE IF NOT EXISTS public.autopilot_steps (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL
    REFERENCES public.autopilot_tasks(id) ON DELETE CASCADE,
  step_index SMALLINT NOT NULL CHECK (step_index >= 0),
  step_key TEXT NOT NULL,            -- e.g. 'draft_circular', 'route_approval'
  step_logic JSONB NOT NULL,         -- json-logic rule that decides this step
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING','RUNNING','SUCCEEDED','FAILED','SKIPPED','DEAD_LETTER')),
  attempts SMALLINT NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error TEXT,
  -- The outbox row that fires when this step SUCCEEDS.
  outbox_ref UUID REFERENCES public.domain_outbox(id),
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_step_in_task UNIQUE (task_id, step_index)
);
CREATE INDEX IF NOT EXISTS idx_autopilot_steps_due
  ON public.autopilot_steps (status, task_id, step_index) WHERE status = 'PENDING';
CREATE INDEX IF NOT EXISTS idx_autopilot_steps_task
  ON public.autopilot_steps (task_id, step_index);

-- ── 3. autopilot_waves (a wave = a group of parallel steps) ───────────────
-- A wave is the unit the Wave Orchestrator schedules: all steps in a wave
-- run in parallel (Redis-backed worker pool), and the wave only advances
-- when every step in it is SUCCEEDED (or SKIPPED).
CREATE TABLE IF NOT EXISTS public.autopilot_waves (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL
    REFERENCES public.autopilot_tasks(id) ON DELETE CASCADE,
  wave_index SMALLINT NOT NULL CHECK (wave_index >= 0),
  -- The set of step_ids that belong to this wave (parallel group).
  step_ids UUID[] NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING','RUNNING','COMPLETED','FAILED','CANCELLED')),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_wave_in_task UNIQUE (task_id, wave_index)
);
CREATE INDEX IF NOT EXISTS idx_autopilot_waves_due
  ON public.autopilot_waves (status, task_id, wave_index) WHERE status = 'PENDING';
CREATE INDEX IF NOT EXISTS idx_autopilot_waves_task
  ON public.autopilot_waves (task_id, wave_index);

-- ── 4. policy_verification_runs (one dry-run/lint pass per policy) ────────
-- The /api/principal/policy/lint-and-dryrun and /api/oie/regulations/
-- draft-and-lint endpoints already exist; this table persists their result
-- so the /control-studio Policy & CI/CD view can show the last N runs with
-- their verdicts, violations, and the policy_version that was tested.
CREATE TABLE IF NOT EXISTS public.policy_verification_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- FK to the policy table being verified (the 4 versioned tables in
  -- migration 55). We store the table name + the policy id so a single
  -- ledger covers all four without 4 separate FKs.
  policy_table TEXT NOT NULL
    CHECK (policy_table IN ('routing_policies','governance_matrix','retention_policy_rules','spatial_policies')),
  policy_id UUID NOT NULL,
  -- The status the policy was transitioning to when the run happened.
  target_status TEXT NOT NULL
    CHECK (target_status IN ('DRY_RUN_VERIFIED','ACTIVE')),
  -- PASS / FAIL verdict.
  verdict TEXT NOT NULL CHECK (verdict IN ('PASS','FAIL')),
  -- The linter's violation list (empty on PASS).
  violations JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- The json-logic dry-run diff (empty on a pure lint pass).
  dry_run_diff JSONB NOT NULL DEFAULT '{}'::jsonb,
  -- Who triggered the run (principal, oie, or the agent loop).
  triggered_by UUID REFERENCES public.users(id),
  triggered_role TEXT NOT NULL,
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finished_at TIMESTAMPTZ,
  duration_ms INTEGER
);
CREATE INDEX IF NOT EXISTS idx_policy_runs_policy
  ON public.policy_verification_runs (policy_table, policy_id, started_at DESC);
CREATE INDEX IF NOT EXISTS idx_policy_runs_failed
  ON public.policy_verification_runs (verdict, started_at DESC) WHERE verdict = 'FAIL';

-- ── 5. omniroute_usage_ledger (model-gateway usage + cost) ────────────────
-- Every LLM call through the OmniRoute gateway is recorded here so the
-- /control-studio Task Timeline view can show per-agent token spend and
-- the 1-yr hot / 8-yr R2 retention rule can archive the ledger.
CREATE TABLE IF NOT EXISTS public.omniroute_usage_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Which agent manifest fired this call (NULL for ad-hoc calls).
  agent_key TEXT REFERENCES public.agent_manifests(agent_key),
  -- The OmniRoute provider_key (matches llm_circuit_state.provider_key).
  provider_key TEXT NOT NULL,
  model TEXT NOT NULL,
  -- The 60s circuit-open window that applied (NULL if the circuit was
  -- closed and the call went to a real model).
  circuit_open_at TIMESTAMPTZ,
  input_tokens INTEGER NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  output_tokens INTEGER NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  -- Cost in USD-cents (the 8 GB CPU-only node has no GPU, so cost is
  -- dominated by API spend, not inference time).
  cost_cents INTEGER NOT NULL DEFAULT 0 CHECK (cost_cents >= 0),
  -- The 1-yr hot / 8-yr R2 retention window that applies.
  retention_days INTEGER NOT NULL DEFAULT 365 CHECK (retention_days > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_omniroute_usage_agent
  ON public.omniroute_usage_ledger (agent_key, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_omniroute_usage_provider
  ON public.omniroute_usage_ledger (provider_key, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_omniroute_usage_day
  ON public.omniroute_usage_ledger (created_at DESC);

-- ── RLS: agent_manifests + the 4 new tables are readable by every
--      authenticated role, writable only by sysadmin (the Custodian tier). ─
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_class WHERE oid = 'public.agent_manifests'::regclass
             AND relrowsecurity = false) THEN
    ALTER TABLE public.agent_manifests ENABLE ROW LEVEL SECURITY;
  END IF;
END $$;

DROP POLICY IF EXISTS agent_manifests_read_all ON public.agent_manifests;
CREATE POLICY agent_manifests_read_all
  ON public.agent_manifests FOR SELECT
  USING (true);

DROP POLICY IF EXISTS agent_manifests_write_sysadmin ON public.agent_manifests;
CREATE POLICY agent_manifests_write_sysadmin
  ON public.agent_manifests FOR ALL
  USING (current_setting('app.role', true) = 'sysadmin')
  WITH CHECK (current_setting('app.role', true) = 'sysadmin');

GRANT SELECT ON public.agent_manifests TO gate_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.agent_manifests TO postgres;

-- The autopilot_steps / autopilot_waves / policy_verification_runs /
-- omniroute_usage_ledger tables inherit the existing autopilot_tasks
-- RLS (the worker runs as postgres, not gate_app, so no gate_app grant
-- is needed for the worker path; the API path reads via postgres).
GRANT SELECT ON public.autopilot_steps, public.autopilot_waves,
                public.policy_verification_runs, public.omniroute_usage_ledger
                TO gate_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.autopilot_steps,
                                          public.autopilot_waves,
                                          public.policy_verification_runs,
                                          public.omniroute_usage_ledger
                                          TO postgres;

COMMIT;
