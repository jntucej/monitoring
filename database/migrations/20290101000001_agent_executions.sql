-- ============================================================================
-- Migration: 20290101000001_agent_executions.sql
-- Purpose: durable agent execution records + events for the CEJOS Agent
--   Control Plane / Execution Platform (Phase 1 vertical slice).
--
--   This migration introduces TWO tables that the existing schema lacks:
--     1. public.agent_executions — one row per agent execution (durable
--        execution identity, desired vs observed state, budget, delegation
--        lineage, correlation/trace ids). The control plane owns desired
--        state; the execution plane reports observed state; they are kept
--        DISTINCT (desired_state vs observed_state columns).
--     2. public.agent_execution_events — append-only execution event log
--        (state transitions, tool calls, approvals, budget, errors) giving
--        every execution an inspectable history.
--
--   Reuse (NOT duplication) of existing structures:
--     - agent_manifests (existing) remains the declarative agent DEFINITION
--       registry. agent_executions.agent_key REFERENCES it. We do NOT create a
--       competing agent registry; executions reference manifests.
--     - agent_traces (existing) remains the per-turn observability trace.
--       agent_executions carry a trace correlation id (trace_request_id) so an
--       execution can be joined to its traces.
--     - operator_actions (existing) remains the human approval queue. An
--       execution that requires approval links via approval_id.
--     - domain_outbox (existing) remains the durable event bridge. Execution
--       admission writes an outbox event for cross-service relay.
--
--   Rollback strategy: DROP TABLE IF EXISTS in reverse dependency order
--   (events first, then executions). No data is migrated away — these are new
--   tables. Safe to re-run (IF NOT EXISTS / IF EXISTS).
--
--   NOT EXECUTED in this task (per build directive §1.2 / §16). Apply only
--   against a CEJOS dev DB after review.
-- ============================================================================

BEGIN;

-- ── 1. agent_executions ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.agent_executions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Which declarative agent definition this execution runs (agent_manifests).
  agent_key TEXT NOT NULL
    REFERENCES public.agent_manifests(agent_key) ON DELETE RESTRICT,
  -- Agent category: role | task | review | coordinator | privileged | single_use.
  agent_category TEXT NOT NULL
    CHECK (agent_category IN ('role','task','review','coordinator','privileged','single_use')),

  -- Durable execution identity + correlation.
  task_id TEXT,                              -- caller-supplied task id (idempotency)
  parent_execution_id UUID
    REFERENCES public.agent_executions(id) ON DELETE SET NULL,  -- delegation lineage
  root_execution_id UUID,                    -- top of the delegation tree
  trace_request_id TEXT,                     -- correlates to agent_traces.request_id
  correlation_id TEXT,                       -- caller correlation / idempotency key

  -- Initiating identity + scope (permission propagation; never escalation).
  initiated_by_user_id TEXT NOT NULL,
  initiated_by_role TEXT NOT NULL,
  department_id TEXT,
  scope_filter JSONB NOT NULL DEFAULT '{}'::jsonb,

  -- Desired state (control plane) vs observed state (execution plane).
  desired_state TEXT NOT NULL DEFAULT 'queued'
    CHECK (desired_state IN ('draft','disabled','enabled','queued','starting','running',
                             'waiting_approval','paused','cancelling','completed','failed',
                             'cancelled','timed_out','expired')),
  observed_state TEXT NOT NULL DEFAULT 'queued'
    CHECK (observed_state IN ('draft','disabled','enabled','queued','starting','running',
                              'waiting_approval','paused','cancelling','completed','failed',
                              'cancelled','timed_out','expired')),

  -- Budgets (enforced at execution + tool boundaries, not just UI).
  budget_tokens INTEGER CHECK (budget_tokens IS NULL OR budget_tokens > 0),
  budget_cost_nuc NUMERIC(12,4) CHECK (budget_cost_nuc IS NULL OR budget_cost_nuc >= 0),
  budget_tool_calls INTEGER CHECK (budget_tool_calls IS NULL OR budget_tool_calls > 0),
  budget_runtime_ms INTEGER CHECK (budget_runtime_ms IS NULL OR budget_runtime_ms > 0),
  budget_delegation_depth SMALLINT NOT NULL DEFAULT 0 CHECK (budget_delegation_depth >= 0),
  tokens_used INTEGER NOT NULL DEFAULT 0 CHECK (tokens_used >= 0),
  cost_used NUMERIC(12,4) NOT NULL DEFAULT 0 CHECK (cost_used >= 0),
  tool_calls_used INTEGER NOT NULL DEFAULT 0 CHECK (tool_calls_used >= 0),

  -- Single-use semantics.
  single_use BOOLEAN NOT NULL DEFAULT FALSE,
  consumed_at TIMESTAMPTZ,                   -- set when a single-use run completes

  -- Model configuration reference (never the secret itself).
  model_profile_key TEXT,
  provider_key TEXT,

  -- Approval linkage (operator_actions) when the policy requires it.
  approval_id UUID,

  -- Outcome + timing.
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  error_code TEXT,
  error_message TEXT,
  outcome JSONB,

  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- A task agent must declare an objective; a coordinator must not exceed its
  -- configured delegation depth (enforced in the app layer, this is the floor).
  CONSTRAINT chk_execution_not_self_parent CHECK (parent_execution_id IS NULL OR parent_execution_id <> id)
);

-- Idempotent admission: one execution per (initiating user, task_id).
CREATE UNIQUE INDEX IF NOT EXISTS uq_agent_executions_task
  ON public.agent_executions (initiated_by_user_id, task_id)
  WHERE task_id IS NOT NULL;

-- Lifecycle queries: by agent, by state, by initiator, by parent (delegation).
CREATE INDEX IF NOT EXISTS idx_agent_executions_agent ON public.agent_executions (agent_key, observed_state);
CREATE INDEX IF NOT EXISTS idx_agent_executions_initiator ON public.agent_executions (initiated_by_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_executions_parent ON public.agent_executions (parent_execution_id)
  WHERE parent_execution_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_agent_executions_active ON public.agent_executions (observed_state)
  WHERE observed_state IN ('queued','starting','running','waiting_approval','paused','cancelling');

COMMENT ON TABLE public.agent_executions IS
  'Durable agent execution records. desired_state = control plane intent; observed_state = execution plane reality. Never conflated.';

-- ── 2. agent_execution_events ───────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.agent_execution_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY,
  execution_id UUID NOT NULL
    REFERENCES public.agent_executions(id) ON DELETE CASCADE,
  seq BIGINT NOT NULL,                       -- per-execution monotonic sequence
  event_type TEXT NOT NULL
    CHECK (event_type IN ('state_change','tool_call','tool_denied','approval_requested',
                          'approval_resolved','delegation','budget','error','heartbeat','note')),
  from_state TEXT,
  to_state TEXT,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb, -- redacted; never raw prompt/response
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_agent_execution_events_seq UNIQUE (execution_id, seq)
);

CREATE INDEX IF NOT EXISTS idx_agent_execution_events_exec ON public.agent_execution_events (execution_id, seq);
CREATE INDEX IF NOT EXISTS idx_agent_execution_events_type ON public.agent_execution_events (event_type, created_at DESC);

COMMENT ON TABLE public.agent_execution_events IS
  'Append-only execution event log. Payloads are redacted; raw prompts/responses are never stored here.';

COMMIT;

-- ── Rollback (manual; not run in this task) ─────────────────────────────────
-- BEGIN;
-- DROP TABLE IF EXISTS public.agent_execution_events;
-- DROP TABLE IF EXISTS public.agent_executions;
-- COMMIT;