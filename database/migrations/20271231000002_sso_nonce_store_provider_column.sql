-- 20271231000002_sso_nonce_store_provider_column.sql
--
-- Records which IdP initiated each SSO nonce so the callback can route the
-- PKCE/code-verifier lookup to the correct provider exchange path.
-- Without this, a direct-Google initiate hits a Keycloak-enabled callback
-- and Keycloak cannot exchange a Google authorization code -> sso_unavailable.
--
-- Idempotent: guarded with IF NOT EXISTS / DO NOTHING.

BEGIN;

ALTER TABLE public.sso_nonce_store
  ADD COLUMN IF NOT EXISTS provider TEXT
    CHECK (provider IN ('keycloak','google') OR provider IS NULL);

-- Backfill existing rows: rows created before this migration have no provider.
-- Treat legacy rows as unknown (callback will keep its fallback behavior).
UPDATE public.sso_nonce_store
   SET provider = 'keycloak'
 WHERE provider IS NULL;

CREATE INDEX IF NOT EXISTS idx_sso_nonce_store_provider
  ON public.sso_nonce_store (provider);

COMMIT;
