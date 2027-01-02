BEGIN;

DROP INDEX IF EXISTS public.idx_external_mcp_oauth_tokens_family;

ALTER TABLE public.external_mcp_oauth_tokens
  DROP COLUMN IF EXISTS family_id;

COMMIT;