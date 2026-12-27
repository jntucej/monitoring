// src/app/api/sysadmin/model-gateway/presets/route.ts
// ─────────────────────────────────────────────────────────────────────────────
// GET  /api/sysadmin/model-gateway/presets — list model presets.
// POST /api/sysadmin/model-gateway/presets — create a preset (sysadmin).
//
// A preset binds a provider + model + an ordered fallback sequence + policy
// metadata (privacy level, cost tier, capability requirements). Fallback
// sequences are validated (no duplicates, primary not repeated) and every
// referenced provider must exist. No secret material is ever involved.
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest } from "next/server";
import { z } from "zod";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { listPresets, createPreset, ModelGatewayError } from "@/lib/model-gateway/repository";
import { validateFallbackSequence } from "@/lib/model-gateway/router";
import { addAudit } from "@/lib/db";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";

const PresetBody = z.object({
  presetKey: z.string().min(1).max(128),
  name: z.string().min(1).max(200),
  description: z.string().max(500).nullable().optional(),
  providerId: z.string().uuid(),
  modelId: z.string().min(1).max(200),
  fallbackProviderIds: z.array(z.string().uuid()).max(8).optional(),
  capabilityRequirements: z.array(z.string().max(64)).max(16).optional(),
  privacyLevel: z.enum(["internal", "confidential", "restricted"]).optional(),
  costTier: z.enum(["low", "medium", "high", "free"]).optional(),
  defaultTemperature: z.number().min(0).max(2).optional(),
  defaultMaxTokens: z.number().int().positive().nullable().optional(),
  enabled: z.boolean().optional(),
});

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const presets = await listPresets(false);
    return ok({
      presets: presets.map((p) => ({
        id: p.id,
        presetKey: p.preset_key,
        name: p.name,
        description: p.description,
        providerId: p.provider_id,
        modelId: p.model_id,
        fallbackProviderIds: p.fallback_provider_ids,
        capabilityRequirements: p.capability_requirements,
        privacyLevel: p.privacy_level,
        costTier: p.cost_tier,
        defaultTemperature: Number(p.default_temperature),
        defaultMaxTokens: p.default_max_tokens,
        enabled: p.enabled,
      })),
      count: presets.length,
    });
  } catch (err) {
    log.error({ msg: "sysadmin.model_gateway.presets.list.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to list presets.", 500);
  }
}

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  const auth = ctx.auth;
  const parsed = PresetBody.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return fail(
      "VALIDATION_FAILED",
      parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      400,
    );
  }
  const body = parsed.data;

  // Validate the fallback sequence before touching the DB.
  const fallbackError = validateFallbackSequence(body.providerId, body.fallbackProviderIds ?? []);
  if (fallbackError) {
    return fail("BAD_REQUEST", `Invalid fallback sequence: ${fallbackError}.`, 400);
  }

  try {
    const preset = await createPreset({
      presetKey: body.presetKey,
      name: body.name,
      description: body.description ?? null,
      providerId: body.providerId,
      modelId: body.modelId,
      fallbackProviderIds: body.fallbackProviderIds ?? [],
      capabilityRequirements: body.capabilityRequirements ?? [],
      privacyLevel: body.privacyLevel ?? "internal",
      costTier: body.costTier ?? "low",
      defaultTemperature: body.defaultTemperature,
      defaultMaxTokens: body.defaultMaxTokens ?? null,
      enabled: body.enabled ?? true,
    });

    await addAudit({
      action: "sysadmin.model_gateway.preset.create",
      userId: auth.userId,
      role: auth.role,
      details: {
        presetKey: preset.preset_key,
        providerId: preset.provider_id,
        modelId: preset.model_id,
        privacyLevel: preset.privacy_level,
        fallbackCount: preset.fallback_provider_ids.length,
      },
    });

    return ok(
      {
        id: preset.id,
        presetKey: preset.preset_key,
        name: preset.name,
        privacyLevel: preset.privacy_level,
        costTier: preset.cost_tier,
        enabled: preset.enabled,
      },
      201,
    );
  } catch (err) {
    if (err instanceof ModelGatewayError) {
      if (err.code === "DUPLICATE_KEY") return fail("CONFLICT", err.message, 409);
      if (err.code === "INVALID_PROVIDER_REF") return fail("BAD_REQUEST", err.message, 400);
    }
    log.error({ msg: "sysadmin.model_gateway.preset.create.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to create preset.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["sysadmin", "admin"],
});

export const POST = withMutationGuard(handlePost, {
  requiredRole: ["sysadmin"],
  requiresStepUp: true,
  rateLimit: { keyPrefix: "sysadmin_model_gateway_preset_create", maxRequests: 20 },
});