// src/app/api/student/outpass-defaults/route.ts
// GET/PATCH /api/student/outpass-defaults — default outpass form values.
// Persisted in public.user_preference_overrides.prefs.outpassDefaults; the
// legacy student_outpass_defaults table does not exist.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

interface OutpassDefaults {
  defaultReason: string;
  defaultGuardianAddress: string;
}

async function handleGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query<{ prefs: Record<string, unknown> }>(
      `SELECT prefs FROM public.user_preference_overrides WHERE user_id = $1::uuid`,
      [ctx.auth.userId],
    );
    const raw = (rows[0]?.prefs?.outpassDefaults ?? {}) as Record<string, unknown>;
    const defaults: OutpassDefaults = {
      defaultReason: typeof raw.defaultReason === "string" ? raw.defaultReason : "",
      defaultGuardianAddress:
        typeof raw.defaultGuardianAddress === "string" ? raw.defaultGuardianAddress : "",
    };
    return ok({
      hasDefaults: Boolean(defaults.defaultReason || defaults.defaultGuardianAddress),
      ...defaults,
    });
  } catch (err) {
    console.error("student/outpass-defaults GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load outpass defaults.", 500);
  }
}

async function handlePatch(req: NextRequest, ctx: { auth: AuthContext }) {
  try {
    const body = (await req.json().catch(() => null)) as {
      defaultReason?: unknown;
      defaultGuardianAddress?: unknown;
    } | null;
    if (!body) return fail("VALIDATION_ERROR", "JSON body required", 400);

    const defaultReason = typeof body.defaultReason === "string" ? body.defaultReason.trim().slice(0, 120) : "";
    const defaultGuardianAddress =
      typeof body.defaultGuardianAddress === "string" ? body.defaultGuardianAddress.trim().slice(0, 500) : "";

    const { rows } = await query<{ prefs: Record<string, unknown> }>(
      `INSERT INTO public.user_preference_overrides (user_id, prefs, updated_at)
       VALUES ($1::uuid, jsonb_build_object('outpassDefaults', jsonb_build_object('defaultReason', $2::text, 'defaultGuardianAddress', $3::text)), now())
       ON CONFLICT (user_id) DO UPDATE SET
         prefs = user_preference_overrides.prefs || jsonb_build_object('outpassDefaults', jsonb_build_object('defaultReason', $2::text, 'defaultGuardianAddress', $3::text)),
         updated_at = now()
       RETURNING prefs`,
      [ctx.auth.userId, defaultReason, defaultGuardianAddress],
    );

    const raw = (rows[0]?.prefs?.outpassDefaults ?? {}) as Record<string, unknown>;
    return ok({
      hasDefaults: Boolean(raw.defaultReason || raw.defaultGuardianAddress),
      defaultReason: typeof raw.defaultReason === "string" ? raw.defaultReason : defaultReason,
      defaultGuardianAddress:
        typeof raw.defaultGuardianAddress === "string" ? raw.defaultGuardianAddress : defaultGuardianAddress,
    });
  } catch (err) {
    console.error("student/outpass-defaults PATCH:", err);
    return fail("INTERNAL_ERROR", "Failed to save outpass defaults.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["student"],
});

export const PATCH = withMutationGuard(handlePatch, {
  requiredRole: ["student"],
  rateLimit: { keyPrefix: "student-outpass-defaults", maxRequests: 30, windowMs: 60_000 },
});
