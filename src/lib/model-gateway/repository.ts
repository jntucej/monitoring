/**
 * model-gateway/repository.ts — persistence adapter for the model gateway
 * (Phase 3). Owns all SQL against public.model_providers / model_presets
 * (migration 20290102000001_model_gateway.sql).
 *
 * Secret rule: NO secret is ever selected, returned, or logged. The
 * `credential_ref` column is a POINTER only; the actual credential is resolved
 * through the permission engine's CredentialLookup at call time and never
 * leaves that layer. Every read path here strips nothing because there is
 * nothing to strip — the schema has no secret column.
 */
import { randomUUID } from "node:crypto";
import { query, withTransaction } from "@/lib/postgres";
import type { DataClassification, CostTier } from "./router";

export interface ModelProviderRow {
  id: string;
  provider_key: string;
  display_name: string;
  api_compat_mode: string;
  base_url: string;
  auth_method: string;
  credential_ref: string | null;
  context_window: number | null;
  capabilities: string[];
  timeout_ms: number;
  max_retries: number;
  health_check_path: string | null;
  data_classification: DataClassification;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface ModelPresetRow {
  id: string;
  preset_key: string;
  name: string;
  description: string | null;
  provider_id: string;
  model_id: string;
  fallback_provider_ids: string[];
  capability_requirements: string[];
  privacy_level: DataClassification;
  cost_tier: CostTier;
  default_temperature: string;
  default_max_tokens: number | null;
  enabled: boolean;
  created_at: string;
  updated_at: string;
}

export class ModelGatewayError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "NOT_FOUND"
      | "DUPLICATE_KEY"
      | "INVALID_PROVIDER_REF"
      | "DB_ERROR"
      | "FK_VIOLATION",
  ) {
    super(message);
    this.name = "ModelGatewayError";
  }
}

const PROVIDER_COLUMNS = `
  id, provider_key, display_name, api_compat_mode, base_url, auth_method,
  credential_ref, context_window, capabilities, timeout_ms, max_retries,
  health_check_path, data_classification, enabled, created_at, updated_at`;

const PRESET_COLUMNS = `
  id, preset_key, name, description, provider_id, model_id,
  fallback_provider_ids, capability_requirements, privacy_level, cost_tier,
  default_temperature, default_max_tokens, enabled, created_at, updated_at`;

export interface CreateProviderInput {
  providerKey: string;
  displayName: string;
  apiCompatMode: string;
  baseUrl: string;
  authMethod: "none" | "bearer" | "api_key_header";
  credentialRef?: string | null;
  contextWindow?: number | null;
  capabilities?: string[];
  timeoutMs?: number;
  maxRetries?: number;
  healthCheckPath?: string | null;
  dataClassification?: DataClassification;
  enabled?: boolean;
}

export interface CreatePresetInput {
  presetKey: string;
  name: string;
  description?: string | null;
  providerId: string;
  modelId: string;
  fallbackProviderIds?: string[];
  capabilityRequirements?: string[];
  privacyLevel?: DataClassification;
  costTier?: CostTier;
  defaultTemperature?: number;
  defaultMaxTokens?: number | null;
  enabled?: boolean;
}

/** Create a provider. Rejects a credential reference when auth is not 'none'. */
export async function createProvider(input: CreateProviderInput): Promise<ModelProviderRow> {
  if (input.authMethod !== "none" && !input.credentialRef) {
    throw new ModelGatewayError(
      `auth_method '${input.authMethod}' requires a credential_ref`,
      "INVALID_PROVIDER_REF",
    );
  }
  const id = randomUUID();
  try {
    const res = await query<ModelProviderRow>(
      `INSERT INTO public.model_providers (
         id, provider_key, display_name, api_compat_mode, base_url, auth_method,
         credential_ref, context_window, capabilities, timeout_ms, max_retries,
         health_check_path, data_classification, enabled
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13,$14)
       RETURNING ${PROVIDER_COLUMNS}`,
      [
        id,
        input.providerKey,
        input.displayName,
        input.apiCompatMode,
        input.baseUrl,
        input.authMethod,
        input.credentialRef ?? null,
        input.contextWindow ?? null,
        JSON.stringify(input.capabilities ?? []),
        input.timeoutMs ?? 30000,
        input.maxRetries ?? 2,
        input.healthCheckPath ?? null,
        input.dataClassification ?? "internal",
        input.enabled ?? true,
      ],
    );
    if (res.rowCount !== 1 || !res.rows[0]) {
      throw new ModelGatewayError("provider insert affected 0 rows", "DB_ERROR");
    }
    return res.rows[0];
  } catch (err) {
    if (err instanceof ModelGatewayError) throw err;
    if (/duplicate key|unique/i.test(String(err))) {
      throw new ModelGatewayError(`provider_key already exists: ${input.providerKey}`, "DUPLICATE_KEY");
    }
    throw err;
  }
}

/** List providers (optionally enabled-only). Never returns a secret. */
export async function listProviders(enabledOnly = false): Promise<ModelProviderRow[]> {
  const res = await query<ModelProviderRow>(
    `SELECT ${PROVIDER_COLUMNS} FROM public.model_providers
      WHERE ($2::boolean = FALSE OR enabled = TRUE)
      ORDER BY display_name ASC`,
    [enabledOnly],
  );
  return res.rows;
}

/** Load one provider by id. */
export async function getProvider(id: string): Promise<ModelProviderRow | null> {
  const res = await query<ModelProviderRow>(
    `SELECT ${PROVIDER_COLUMNS} FROM public.model_providers WHERE id = $1`,
    [id],
  );
  return res.rows[0] ?? null;
}

/** Create a preset. Validates that the provider + every fallback exist. */
export async function createPreset(input: CreatePresetInput): Promise<ModelPresetRow> {
  const id = randomUUID();
  const fallbacks = input.fallbackProviderIds ?? [];

  return withTransaction(async (client) => {
    // Validate the primary provider exists.
    const primary = await client.query(`SELECT 1 FROM public.model_providers WHERE id = $1`, [input.providerId]);
    if ((primary.rowCount ?? 0) === 0) {
      throw new ModelGatewayError(`unknown provider: ${input.providerId}`, "INVALID_PROVIDER_REF");
    }
    // Validate every fallback provider exists.
    for (const fb of fallbacks) {
      const r = await client.query(`SELECT 1 FROM public.model_providers WHERE id = $1`, [fb]);
      if ((r.rowCount ?? 0) === 0) {
        throw new ModelGatewayError(`unknown fallback provider: ${fb}`, "INVALID_PROVIDER_REF");
      }
    }

    const res = await client.query<ModelPresetRow>(
      `INSERT INTO public.model_presets (
         id, preset_key, name, description, provider_id, model_id,
         fallback_provider_ids, capability_requirements, privacy_level, cost_tier,
         default_temperature, default_max_tokens, enabled
       ) VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10,$11,$12,$13)
       RETURNING ${PRESET_COLUMNS}`,
      [
        id,
        input.presetKey,
        input.name,
        input.description ?? null,
        input.providerId,
        input.modelId,
        JSON.stringify(fallbacks),
        JSON.stringify(input.capabilityRequirements ?? []),
        input.privacyLevel ?? "internal",
        input.costTier ?? "low",
        input.defaultTemperature ?? 0.2,
        input.defaultMaxTokens ?? null,
        input.enabled ?? true,
      ],
    );
    if (res.rowCount !== 1 || !res.rows[0]) {
      throw new ModelGatewayError("preset insert affected 0 rows", "DB_ERROR");
    }
    return res.rows[0];
  });
}

/** List presets (optionally enabled-only). */
export async function listPresets(enabledOnly = false): Promise<ModelPresetRow[]> {
  const res = await query<ModelPresetRow>(
    `SELECT ${PRESET_COLUMNS} FROM public.model_presets
      WHERE ($2::boolean = FALSE OR enabled = TRUE)
      ORDER BY name ASC`,
    [enabledOnly],
  );
  return res.rows;
}

/** Load one preset by id. */
export async function getPreset(id: string): Promise<ModelPresetRow | null> {
  const res = await query<ModelPresetRow>(
    `SELECT ${PRESET_COLUMNS} FROM public.model_presets WHERE id = $1`,
    [id],
  );
  return res.rows[0] ?? null;
}