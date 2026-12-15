-- ============================================================================
-- Migration: 20271230000007_identity_sso_external_tables.sql
-- Purpose: ADDITIVE, reversible persistence for the institutional Google-SSO
--   integration. Three new tables only. No existing table is altered or
--   mutated; no academic data (users / student_details) is touched.
--
--   external_identities : one institutional account linked to one upstream
--                        (Google/Keycloak/OIDC) subject. The permanent
--                        external key is provider_subject (Google `sub`).
--                        Matching key for initial link is lower(users.email).
--   sso_providers       : provider configuration (client id, issuer, redirect,
--                        scopes, pkce, enabled). Secrets live ONLY in the
--                        server-side config jsonb — never rendered in UI.
--   sso_nonce_store     : short-TTL PKCE `state`/`code_verifier` store so a
--                        cross-origin browser flow can complete the exchange.
--
-- Constraints:
--   * UNIQUE (provider, provider_subject)          -> one Google sub -> one
--     account. A second account claiming the same sub FAILS the link and is
--     surfaced as an audited conflict (never silent auto-link).
--   * UNIQUE (user_id, provider, provider_subject) -> one link row per
--     account+provider+subject (idempotent first-link).
--
-- Replay-safe: CREATE TABLE IF NOT EXISTS + DO $$ RLS guards (matches the
--   20271230000005 convention). Rollback = DROP TABLE external_identities,
--   sso_providers, sso_nonce_store (no data loss, no schema change to users).
-- ============================================================================

-- RLS is forced on for app data in this schema; guard the new tables the same
-- way the 20271230000005 migration guards staff_profiles.
DO $$
BEGIN
  IF (SELECT count(*) FROM pg_class WHERE relname = 'external_identities') = 0 THEN
    CREATE TABLE IF NOT EXISTS external_identities (
      id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id            uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider           text NOT NULL CHECK (provider IN ('google', 'keycloak', 'oidc')),
      provider_subject   text NOT NULL,                 -- stable upstream subject (Google `sub`)
      provider_email     text,                          -- upstream verified email (display/match aid)
      email_verified     boolean NOT NULL DEFAULT false,
      status             text NOT NULL DEFAULT 'linked' CHECK (status IN ('linked', 'unlinked', 'conflict', 'pending_approval')),
      linked_at          timestamptz NOT NULL DEFAULT now(),
      linked_by          uuid REFERENCES users(id) ON DELETE SET NULL,  -- admin who authorised the link
      created_at         timestamptz NOT NULL DEFAULT now(),
      updated_at         timestamptz
    );
    CREATE UNIQUE INDEX IF NOT EXISTS uq_extid_provider_subject   ON external_identities (provider, provider_subject);
    CREATE UNIQUE INDEX IF NOT EXISTS uq_extid_user_provider_sub  ON external_identities (user_id, provider, provider_subject);
    CREATE INDEX          IF NOT EXISTS idx_extid_user            ON external_identities (user_id);
    CREATE INDEX          IF NOT EXISTS idx_extid_email_norm      ON external_identities (lower(provider_email));
    ALTER TABLE external_identities ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS external_identities_gate_app ON external_identities;
    CREATE POLICY external_identities_gate_app ON external_identities FOR ALL TO gate_app USING (true) WITH CHECK (true);
  END IF;
END
$$;

DO $$
BEGIN
  IF (SELECT count(*) FROM pg_class WHERE relname = 'sso_providers') = 0 THEN
    CREATE TABLE IF NOT EXISTS sso_providers (
      id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      kind        text NOT NULL UNIQUE CHECK (kind IN ('google', 'keycloak', 'oidc')),
      name        text,
      client_id   text,
      issuer_url  text,
      redirect_uri text,
      post_logout_redirect_uri text,
      scopes      text[],
      pkce_method text NOT NULL DEFAULT 'S256' CHECK (pkce_method IN ('S256', 'plain')),
      auth_mode   text NOT NULL DEFAULT 'client_secret_post',
      enabled     boolean NOT NULL DEFAULT false,
      -- server-side-only configuration (client secret, token lifetime, etc.).
      -- Never selected by the UI read path; the read path uses the public
      -- columns above. See 20271230000007 note + security-hardening doc.
      config      jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at  timestamptz NOT NULL DEFAULT now(),
      updated_at  timestamptz
    );
    ALTER TABLE sso_providers ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS sso_providers_gate_app ON sso_providers;
    CREATE POLICY sso_providers_gate_app ON sso_providers FOR ALL TO gate_app USING (true) WITH CHECK (true);
  END IF;
END
$$;

DO $$
BEGIN
  IF (SELECT count(*) FROM pg_class WHERE relname = 'sso_nonce_store') = 0 THEN
    CREATE TABLE IF NOT EXISTS sso_nonce_store (
      id              text PRIMARY KEY,          -- the OAuth `state` value
      code_verifier   text NOT NULL,
      user_email_hint text,
      created_at      timestamptz NOT NULL DEFAULT now(),
      expires_at      timestamptz NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_sso_nonce_expires ON sso_nonce_store (expires_at);
    ALTER TABLE sso_nonce_store ENABLE ROW LEVEL SECURITY;
    DROP POLICY IF EXISTS sso_nonce_store_gate_app ON sso_nonce_store;
    CREATE POLICY sso_nonce_store_gate_app ON sso_nonce_store FOR ALL TO gate_app USING (true) WITH CHECK (true);
  END IF;
END
$$;
