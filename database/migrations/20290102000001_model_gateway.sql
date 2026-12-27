-- ============================================================================
-- Migration: 20290102000001_model_gateway.sql
-- Purpose: provider-neutral model configuration for the CEJOS AI Console
--   (Phase 3 model gateway). Introduces:
--     1. public.model_providers — provider-neutral endpoint configuration
--        (OpenAI-compatible + local/Ollama + future adapters).
--     2. public.model_presets — reusable model configurations (base model +
--        routing/fallback/capability/cost metadata) assignable to agents.
--
--   Secret handling: NO secret column exists. Credentials are referenced by
--   `credential_ref` (a pointer resolved through the existing permission
--   engine's CredentialLookup at call time — the secret never lives in this
--   table, never appears in an API response, and is never logged). This
--   matches model-runtime/config.ts ("No secret material is read here") and
--   the permission engine's "credential NEVER leaves this layer" rule.
--
--   Reuse (NOT duplication): the existing Ollama endpoints in
--   model-runtime/config.ts (AI_M1_URL / AI_M3_URL) remain the DEFAULT local
--   provider. This table lets admins ADD endpoints/presets on top; it does not
--   replace the env-var config, it extends it.
--
--   Rollback: DROP TABLE IF EXISTS in reverse dependency order (presets, then
--   providers). New tables — no data migrated away. Safe to re-run.
--
--   NOT EXECUTED in this task (per build directive §1.2 / §16).
-- ============================================================================

BEGIN;

-- ── 1. model_providers ──────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.model_providers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_key TEXT NOT NULL UNIQUE,        -- stable identifier, e.g. 'ollama-local', 'openai-compatible-1'
  display_name TEXT NOT NULL,
  -- 'openai_compatible' | 'ollama' | 'local' | 'custom' (extensible for future
  -- provider adapters; execution code dispatches on this, never hardcodes).
  api_compat_mode TEXT NOT NULL DEFAULT 'openai_compatible'
    CHECK (api_compat_mode IN ('openai_compatible','ollama','local','custom')),
  base_url TEXT NOT NULL,
  -- 'none' (local, no auth) | 'bearer' | 'api_key_header'. The secret itself is
  -- NEVER stored here — only the reference + the method.
  auth_method TEXT NOT NULL DEFAULT 'none'
    CHECK (auth_method IN ('none','bearer','api_key_header')),
  -- Pointer resolved via the permission engine CredentialLookup at call time.
  -- NULL when auth_method = 'none'.
  credential_ref TEXT,
  -- Capability + routing metadata.
  context_window INTEGER CHECK (context_window IS NULL OR context_window > 0),
  capabilities JSONB NOT NULL DEFAULT '[]'::jsonb,  -- e.g. ["chat","tools","vision","embedding"]
  timeout_ms INTEGER NOT NULL DEFAULT 30000 CHECK (timeout_ms > 0),
  max_retries INTEGER NOT NULL DEFAULT 2 CHECK (max_retries >= 0),
  health_check_path TEXT,                    -- e.g. '/health' or '/api/tags' (ollama)
  -- Data classification this provider may handle. A local provider is
  -- 'internal'; a cloud provider may be 'restricted'. Fallback respects this.
  data_classification TEXT NOT NULL DEFAULT 'internal'
    CHECK (data_classification IN ('internal','confidential','restricted')),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  -- A credential_ref is required whenever auth is not 'none'.
  CONSTRAINT chk_provider_credential_required CHECK (
    auth_method = 'none' OR credential_ref IS NOT NULL
  )
);

CREATE INDEX IF NOT EXISTS idx_model_providers_enabled
  ON public.model_providers (enabled) WHERE enabled = TRUE;
CREATE INDEX IF NOT EXISTS idx_model_providers_classification
  ON public.model_providers (data_classification);

COMMENT ON TABLE public.model_providers IS
  'Provider-neutral model endpoints. Secrets are referenced (credential_ref), never stored. Data classification gates fallback.';

-- ── 2. model_presets ────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.model_presets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  preset_key TEXT NOT NULL UNIQUE,          -- stable identifier, e.g. 'fast-router'
  name TEXT NOT NULL,
  description TEXT,
  -- The provider + model this preset resolves to.
  provider_id UUID NOT NULL REFERENCES public.model_providers(id) ON DELETE RESTRICT,
  model_id TEXT NOT NULL,                   -- e.g. 'qwen3:1.7b', 'gpt-4o-mini'
  -- Fallback sequence: ordered provider_ids tried when the primary fails.
  -- Each fallback must respect data classification + provider allowlists (the
  -- router enforces this; a local failure never silently routes restricted
  -- data to a cloud provider).
  fallback_provider_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
  -- Policy-restricted routing.
  capability_requirements JSONB NOT NULL DEFAULT '[]'::jsonb,  -- e.g. ["tools"]
  privacy_level TEXT NOT NULL DEFAULT 'internal'
    CHECK (privacy_level IN ('internal','confidential','restricted')),
  cost_tier TEXT NOT NULL DEFAULT 'low'
    CHECK (cost_tier IN ('low','medium','high','free')),
  -- Generation defaults (overridable per task within policy bounds).
  default_temperature NUMERIC(3,2) NOT NULL DEFAULT 0.2 CHECK (default_temperature >= 0 AND default_temperature <= 2),
  default_max_tokens INTEGER CHECK (default_max_tokens IS NULL OR default_max_tokens > 0),
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_model_presets_enabled
  ON public.model_presets (enabled) WHERE enabled = TRUE;
CREATE INDEX IF NOT EXISTS idx_model_presets_provider
  ON public.model_presets (provider_id);

COMMENT ON TABLE public.model_presets IS
  'Reusable model configurations. Fallback sequences respect privacy_level + provider data_classification — no silent cross-classification routing.';

COMMIT;

-- ── Rollback (manual; not run in this task) ─────────────────────────────────
-- BEGIN;
-- DROP TABLE IF EXISTS public.model_presets;
-- DROP TABLE IF EXISTS public.model_providers;
-- COMMIT;