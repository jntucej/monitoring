BEGIN;

ALTER TABLE public.external_mcp_oauth_clients
  DROP COLUMN IF EXISTS client_secret_hash;

COMMIT;