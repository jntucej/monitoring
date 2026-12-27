// src/app/api/sysadmin/model-gateway/providers/route.ts
// ─────────────────────────────────────────────────────────────────────────────
// GET  /api/sysadmin/model-gateway/providers — list configured model providers.
// POST /api/sysadmin/model-gateway/providers — register a provider (sysadmin).
//
// Secret rule: a provider stores a credential_REF (a pointer resolved through
// the permission engine at call time), never the secret itself. The response
// never carries secret material. Connectivity is NOT health-checked here —
// this slice registers configuration only; an actual permitted health check is
// a separate, explicitly-invoked operation (never claimed without running).
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest } from "next/server";
import { z } from "zod";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import {
  listProviders,
  createProvider,
  ModelGatewayError,
} from "@/lib/model-gateway/repository";
import { addAudit } from "@/lib/db";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";

const ProviderBody = z.object({
  providerKey: z.string().min(1).max(128),
  displayName: z.string().min(1).max(200),
  apiCompatMode: z.enum(["openai_compatible", "ollama", "local", "custom"]),
  baseUrl: z.string().url(),
  authMethod: z.enum(["none", "bearer", "api_key_header"]),
  credentialRef: z.string().max(200).nullable().optional(),
  contextWindow: z.number().int().positive().nullable().optional(),
  capabilities: z.array(z.string().max(64)).max(32).optional(),
  timeoutMs: z.number().int().positive().max(600_000).optional(),
  maxRetries: z.number().int().min(0).max(10).optional(),
  healthCheckPath: z.string().max(200).nullable().optional(),
  dataClassification: z.enum(["internal", "confidential", "restricted"]).optional(),
  enabled: z.boolean().optional(),
});

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const providers = await listProviders(false);
    // Never return credential_ref contents beyond the pointer itself (it is not
    // a secret), but keep the response minimal.
    return ok({
      providers: providers.map((p) => ({
        id: p.id,
        providerKey: p.provider_key,
        displayName: p.display_name,
        apiCompatMode: p.api_compat_mode,
        baseUrl: p.base_url,
        authMethod: p.auth_method,
        hasCredentialRef: Boolean(p.credential_ref),
        contextWindow: p.context_window,
        capabilities: p.capabilities,
        timeoutMs: p.timeout_ms,
        maxRetries: p.max_retries,
        healthCheckPath: p.health_check_path,
        dataClassification: p.data_classification,
        enabled: p.enabled,
      })),
      count: providers.length,
    });
  } catch (err) {
    log.error({ msg: "sysadmin.model_gateway.providers.list.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to list providers.", 500);
  }
}

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  const auth = ctx.auth;
  const parsed = ProviderBody.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return fail(
      "VALIDATION_FAILED",
      parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; "),
      400,
    );
  }
  const body = parsed.data;

  try {
    const provider = await createProvider({
      providerKey: body.providerKey,
      displayName: body.displayName,
      apiCompatMode: body.apiCompatMode,
      baseUrl: body.baseUrl,
      authMethod: body.authMethod,
      credentialRef: body.credentialRef ?? null,
      contextWindow: body.contextWindow ?? null,
      capabilities: body.capabilities ?? [],
      timeoutMs: body.timeoutMs,
      maxRetries: body.maxRetries,
      healthCheckPath: body.healthCheckPath ?? null,
      dataClassification: body.dataClassification ?? "internal",
      enabled: body.enabled ?? true,
    });

    await addAudit({
      action: "sysadmin.model_gateway.provider.create",
      userId: auth.userId,
      role: auth.role,
      details: { providerKey: provider.provider_key, baseUrl: provider.base_url, dataClassification: provider.data_classification },
    });

    return ok(
      {
        id: provider.id,
        providerKey: provider.provider_key,
        displayName: provider.display_name,
        dataClassification: provider.data_classification,
        enabled: provider.enabled,
        note: "Provider registered. Connectivity is not health-checked at registration; run an explicit health check to verify.",
      },
      201,
    );
  } catch (err) {
    if (err instanceof ModelGatewayError) {
      if (err.code === "DUPLICATE_KEY") return fail("CONFLICT", err.message, 409);
      if (err.code === "INVALID_PROVIDER_REF") return fail("BAD_REQUEST", err.message, 400);
    }
    log.error({ msg: "sysadmin.model_gateway.provider.create.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to register provider.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["sysadmin", "admin"],
});

export const POST = withMutationGuard(handlePost, {
  requiredRole: ["sysadmin"],
  requiresStepUp: true,
  rateLimit: { keyPrefix: "sysadmin_model_gateway_provider_create", maxRequests: 20 },
});