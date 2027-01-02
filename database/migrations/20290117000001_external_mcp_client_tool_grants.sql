BEGIN;

-- Per-client tool allowlist.
-- NULL = all tools allowed by the client's scopes (legacy/default).
-- []  = explicit deny: no tools.
-- Array = only these registered tool names.
ALTER TABLE public.external_mcp_clients
  ADD COLUMN IF NOT EXISTS tool_grants JSONB;

COMMENT ON COLUMN public.external_mcp_clients.tool_grants IS
  'Explicit tool allowlist. NULL = all scope-allowed tools; [] = none; array = exact registered tool names.';

COMMIT;
