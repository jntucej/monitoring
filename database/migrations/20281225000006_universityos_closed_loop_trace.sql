-- 20281225000006_universityos_closed_loop_trace.sql
--
-- Enables the closed-loop trace of the merged UniversityOS autonomous layer
-- into the agent trace feed. The worker's universityos-closed-loop job
-- (worker/index.mjs) writes an agent_traces row per 5-min snapshot of the
-- read-only gate connector (occupancy / device-health / events / universe),
-- with actor_role = 'system' and lane = 'universityos'.
--
-- This migration only registers the 'system' actor role in the audit trail
-- conventions; no schema change is required because agent_traces.actor_role
-- is free text. Kept as a forward marker so migrate tracks the feature.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_type WHERE typname = 'audit_role'
  ) THEN
    RAISE NOTICE 'no audit_role type; agent_traces.actor_role is free text - nothing to register';
  ELSE
    PERFORM 1;
  END IF;
END $$;
