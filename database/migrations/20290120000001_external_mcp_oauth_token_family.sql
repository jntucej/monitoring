-- Migration: 20290120000001_external_mcp_oauth_token_family
-- Purpose: track refresh-token families so reuse revokes only that family.
--
-- Additive-only. Backfills legacy tokens with the client as family, then makes
-- family_id required for new tokens.

BEGIN;

ALTER TABLE public.external_mcp_oauth_tokens
  ADD COLUMN IF NOT EXISTS family_id UUID;

UPDATE public.external_mcp_oauth_tokens
   SET family_id = client_id
 WHERE family_id IS NULL;

ALTER TABLE public.external_mcp_oauth_tokens
  ALTER COLUMN family_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS idx_external_mcp_oauth_tokens_family
  ON public.external_mcp_oauth_tokens (family_id, revoked_at);

COMMIT;