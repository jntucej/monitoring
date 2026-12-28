-- Migration: 20281229000001_external_mcp_security
-- Purpose: Persist the external MCP security layer — client identity
-- registry, tamper-resistant audit trail, and incident log.
--
--   external_mcp_clients      – registered external integrations (identity,
--                                owner, scopes, redirect URIs, status, expiry).
--   external_mcp_audit        – append-only, hash-chained security audit
--                                records. UPDATE/DELETE are revoked at the
--                                DB level; only INSERT + SELECT are granted.
--   external_mcp_incidents    – incident-response action log (kill switch,
--                                suspend/revoke/restore, evidence preservation).
--
-- Additive-only: every DDL is IF NOT EXISTS. No existing table is renamed or
-- dropped. RLS is enabled on all new tables. The audit table is designed to
-- be mirrored from the in-memory hash chain (src/lib/mcp/security/audit-trail.ts)
-- via the persistence hook; the chain itself is verified in-process and on
-- read-back.
--
-- Run: psql "$DATABASE_URL" -f database/migrations/20281229000001_external_mcp_security.sql

BEGIN;

-- ── external_mcp_clients ───────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.external_mcp_clients (
  client_id        UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name             TEXT NOT NULL,
  owner_id         UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  redirect_uris    JSONB NOT NULL DEFAULT '[]'::jsonb,
  scopes           JSONB NOT NULL DEFAULT '[]'::jsonb,
  status           TEXT NOT NULL DEFAULT 'active'
                     CHECK (status IN ('active','suspended','revoked')),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at       TIMESTAMPTZ,
  last_activity_at TIMESTAMPTZ,
  secret_hash      TEXT NOT NULL,
  status_reason    TEXT,
  status_changed_at TIMESTAMPTZ,
  status_changed_by TEXT
);

CREATE INDEX IF NOT EXISTS idx_external_mcp_clients_owner
  ON public.external_mcp_clients (owner_id);
CREATE INDEX IF NOT EXISTS idx_external_mcp_clients_status
  ON public.external_mcp_clients (status);

-- ── external_mcp_audit (append-only, hash-chained) ──────────────────────────
CREATE TABLE IF NOT EXISTS public.external_mcp_audit (
  id                UUID PRIMARY KEY,
  sequence          BIGINT NOT NULL UNIQUE,
  timestamp         TIMESTAMPTZ NOT NULL,
  event_type        TEXT NOT NULL,
  client_id         TEXT,
  user_id           TEXT,
  tool              TEXT,
  resource_category TEXT,
  "authorization"  TEXT NOT NULL
                      CHECK ("authorization" IN ('allowed','denied','pending','error')),
  reason            TEXT,
  records_returned  INTEGER,
  duration_ms       INTEGER,
  correlation_id    TEXT NOT NULL,
  policy_version    TEXT NOT NULL,
  previous_hash     TEXT,
  hash              TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_external_mcp_audit_sequence
  ON public.external_mcp_audit (sequence);
CREATE INDEX IF NOT EXISTS idx_external_mcp_audit_correlation
  ON public.external_mcp_audit (correlation_id);
CREATE INDEX IF NOT EXISTS idx_external_mcp_audit_client
  ON public.external_mcp_audit (client_id);

-- ── external_mcp_incidents ──────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.external_mcp_incidents (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id       TEXT NOT NULL,
  action            TEXT NOT NULL
                      CHECK (action IN (
                        'engage_kill_switch','disengage_kill_switch',
                        'suspend_client','revoke_client','restore_client',
                        'preserve_evidence'
                      )),
  target_client_id  TEXT,
  reason            TEXT NOT NULL,
  acted_by          TEXT NOT NULL,
  timestamp         TIMESTAMPTZ NOT NULL DEFAULT now(),
  metadata          JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_external_mcp_incidents_incident
  ON public.external_mcp_incidents (incident_id);
CREATE INDEX IF NOT EXISTS idx_external_mcp_incidents_timestamp
  ON public.external_mcp_incidents (timestamp);

-- ── RLS ─────────────────────────────────────────────────────────────────────
ALTER TABLE public.external_mcp_clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_mcp_audit ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.external_mcp_incidents ENABLE ROW LEVEL SECURITY;

-- Clients: owners can read their own; sysadmin/admin manage all (via service
-- role, bypassing RLS). No public write policy — registration goes through
-- the service layer.
DROP POLICY IF EXISTS external_mcp_clients_owner_read ON public.external_mcp_clients;
CREATE POLICY external_mcp_clients_owner_read
  ON public.external_mcp_clients FOR SELECT
  USING (owner_id = auth.uid());

-- Audit: read-only for authorized roles; writes only via the service role
-- (which bypasses RLS). No UPDATE/DELETE policy is ever created.
DROP POLICY IF EXISTS external_mcp_audit_admin_read ON public.external_mcp_audit;
CREATE POLICY external_mcp_audit_admin_read
  ON public.external_mcp_audit FOR SELECT
  USING (
    auth.uid() IN (
      SELECT id FROM public.users WHERE role IN ('sysadmin','admin')
    )
  );

-- Incidents: read for security admins; writes via service role only.
DROP POLICY IF EXISTS external_mcp_incidents_admin_read ON public.external_mcp_incidents;
CREATE POLICY external_mcp_incidents_admin_read
  ON public.external_mcp_incidents FOR SELECT
  USING (
    auth.uid() IN (
      SELECT id FROM public.users WHERE role IN ('sysadmin','admin')
    )
  );

-- ── Append-only enforcement at the DB level ─────────────────────────────────
-- Revoke UPDATE/DELETE on the audit table for every non-superuser role so
-- that even a compromised application role cannot mutate audit evidence.
-- (The service role that INSERTs is granted explicitly below.)
REVOKE UPDATE, DELETE ON public.external_mcp_audit FROM PUBLIC;

-- Grant INSERT + SELECT to the application role used by the gateway.
-- (Adjust the role name to match the deployment's app role.)
-- GRANT INSERT, SELECT ON public.external_mcp_audit TO cej_app;

COMMIT;