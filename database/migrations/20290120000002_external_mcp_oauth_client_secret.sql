-- Migration: 20290120000002_external_mcp_oauth_client_secret
-- Purpose: support confidential OAuth clients with client_secret_basic.

BEGIN;

ALTER TABLE public.external_mcp_oauth_clients
  ADD COLUMN IF NOT EXISTS client_secret_hash TEXT;

COMMIT;