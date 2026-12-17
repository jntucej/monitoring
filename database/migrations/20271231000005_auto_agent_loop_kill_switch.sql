-- 20271231000005_auto_agent_loop_kill_switch.sql
--
-- Default-OFF, fail-closed automation control for agent-loop.
--
-- Before: agent_loop.js runs unconditionally every 5 minutes; there is no
--   automation_controls row gating it, so it cannot be disabled by sysadmin.
-- After:  a new row `auto_agent_loop_enabled` seeded with enabled=FALSE.
--   The worker job checks this row first; when the row is missing, false,
--   or unreadable the job MUST skip (fail-closed), which is the opposite
--   of audit_log_rotation's fail-open default (that one is safe to run).
--   Manual invocation via the sysadmin UI (/sysadmin worker-jobs "Run")
--   bypasses the switch and executes the job on demand — preserved.
--
-- Idempotent: ON CONFLICT DO NOTHING.
-- Non-destructive: adds one row, changes nothing existing.

BEGIN;

INSERT INTO public.automation_controls (name, enabled, reason)
VALUES
  ('auto_agent_loop_enabled', FALSE,
   'default-OFF: agent-loop autonomous remediation requires explicit opt-in')
ON CONFLICT (name) DO NOTHING;

COMMIT;
