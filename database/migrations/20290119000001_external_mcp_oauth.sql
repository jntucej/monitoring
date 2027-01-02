-- Migration: 20290119000001_external_mcp_oauth
-- Purpose: OAuth 2.1 (authorization code + PKCE) support for Personal MCP.
--
-- external_mcp_oauth_clients – public/registered OAuth clients and their
--                              external MCP client link.
-- external_mcp_oauth_codes   – short-lived authorization codes (hashed).
-- external_mcp_oauth_tokens  – access/refresh tokens (hashed, revocable).
--
-- Additive-only. RLS enabled. No plaintext tokens stored.

BEGIN;

CREATE TABLE IF NOT EXISTS public.external_mcp_agent_preferences (
  user_id         UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  response_style  TEXT NOT NULL DEFAULT 'concise'
                    CHECK (response_style IN ('concise','detailed')),
  show_tool_details BOOLEAN NOT NULL DEFAULT false,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.external_mcp_security_events (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type    TEXT NOT NULL,
  severity      TEXT NOT NULL DEFAULT 'medium'
                  CHECK (severity IN ('low','medium','high','critical')),
  owner_id      UUID REFERENCES public.users(id) ON DELETE SET NULL,
  client_id     UUID,
  description   TEXT NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_external_mcp_security_events_owner
  ON public.external_mcp_security_events(owner_id, created_at DESC);

ALTER TABLE public.external_mcp_security_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS oauth_security_events_owner ON public.external_mcp_security_events;
CREATE POLICY oauth_security_events_owner ON public.external_mcp_security_events
  FOR SELECT USING (owner_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.external_mcp_oauth_clients (
  id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id             UUID NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  owner_id              UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  external_client_id    UUID NOT NULL REFERENCES public.external_mcp_clients(client_id) ON DELETE CASCADE,
  client_name           TEXT NOT NULL,
  redirect_uris         JSONB NOT NULL DEFAULT '[]'::jsonb,
  scopes                JSONB NOT NULL DEFAULT '["mcp:read"]'::jsonb,
  token_endpoint_auth_method TEXT NOT NULL DEFAULT 'none'
                           CHECK (token_endpoint_auth_method IN ('none','client_secret_basic')),
  client_secret_hash TEXT,
  status                TEXT NOT NULL DEFAULT 'active'
                           CHECK (status IN ('active','revoked')),
  created_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_external_mcp_oauth_clients_owner
  ON public.external_mcp_oauth_clients(owner_id);

CREATE TABLE IF NOT EXISTS public.external_mcp_oauth_codes (
  code_hash                TEXT PRIMARY KEY,
  client_id                UUID NOT NULL REFERENCES public.external_mcp_oauth_clients(client_id) ON DELETE CASCADE,
  owner_id                 UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  external_client_id       UUID NOT NULL REFERENCES public.external_mcp_clients(client_id) ON DELETE CASCADE,
  redirect_uri             TEXT NOT NULL,
  scopes                   JSONB NOT NULL DEFAULT '["mcp:read"]'::jsonb,
  code_challenge           TEXT NOT NULL,
  code_challenge_method    TEXT NOT NULL DEFAULT 'S256'
                           CHECK (code_challenge_method = 'S256'),
  expires_at               TIMESTAMPTZ NOT NULL,
  consumed_at              TIMESTAMPTZ,
  created_at               TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_external_mcp_oauth_codes_client
  ON public.external_mcp_oauth_codes(client_id, expires_at);

CREATE TABLE IF NOT EXISTS public.external_mcp_oauth_tokens (
  token_hash          TEXT PRIMARY KEY,
  token_type          TEXT NOT NULL CHECK (token_type IN ('access','refresh')),
  client_id           UUID NOT NULL REFERENCES public.external_mcp_oauth_clients(client_id) ON DELETE CASCADE,
  owner_id            UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  external_client_id  UUID NOT NULL REFERENCES public.external_mcp_clients(client_id) ON DELETE CASCADE,
  scopes              JSONB NOT NULL DEFAULT '["mcp:read"]'::jsonb,
  family_id           UUID,
  expires_at          TIMESTAMPTZ NOT NULL,
  revoked_at          TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_external_mcp_oauth_tokens_client
  ON public.external_mcp_oauth_tokens(client_id, expires_at);

-- RLS: users may read/write only rows they own. The MCP gateway and OAuth
-- routes run with a server-side trusted role, so RLS is defense-in-depth.
ALTER TABLE public.external_mcp_oauth_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_mcp_oauth_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_mcp_oauth_tokens ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS oauth_clients_owner ON public.external_mcp_oauth_clients;
CREATE POLICY oauth_clients_owner ON public.external_mcp_oauth_clients
  FOR ALL USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS oauth_codes_owner ON public.external_mcp_oauth_codes;
CREATE POLICY oauth_codes_owner ON public.external_mcp_oauth_codes
  FOR ALL USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS oauth_tokens_owner ON public.external_mcp_oauth_tokens;
CREATE POLICY oauth_tokens_owner ON public.external_mcp_oauth_tokens
  FOR ALL USING (owner_id = auth.uid()) WITH CHECK (owner_id = auth.uid());

COMMIT;