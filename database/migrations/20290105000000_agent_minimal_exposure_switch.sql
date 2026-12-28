-- 20290105000000_agent_minimal_exposure_switch.sql
-- Phase H: register the `agent_minimal_exposure` automation control for the
-- user-aware minimal tool-exposure pipeline in /api/bot/chat.
--
-- DEFAULT OFF (false). The legacy RAG path of /api/bot/chat is unchanged
-- until an operator explicitly enables this control. Unknown automation
-- control names fail open, so until this row exists the pipeline would be
-- active-by-default on the next deploy — this migration makes the default
-- state explicit and auditable.

BEGIN;

INSERT INTO public.automation_controls (name, enabled)
VALUES (
  'agent_minimal_exposure',
  FALSE
)
ON CONFLICT (name) DO UPDATE
SET enabled = EXCLUDED.enabled;

COMMIT;
