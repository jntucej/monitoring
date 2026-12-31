// src/app/api/student/commute/route.ts
// GET/PATCH /api/student/commute — student commute preference.
// Persisted in public.user_preference_overrides.prefs.commute; no fabricated
// student_commute table exists.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

const MODES = ["bus", "parent", "own", "walk"] as const;

async function handleGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query<{ prefs: Record<string, unknown> }>(
      `SELECT prefs FROM public.user_preference_overrides WHERE user_id = $1::uuid`,
      [ctx.auth.userId],
    );
    const commute = (rows[0]?.prefs?.commute ?? {}) as { mode?: string; address?: string };
    return ok({
      mode: typeof commute.mode === "string" ? commute.mode : "bus",
      address: typeof commute.address === "string" ? commute.address : "",
    });
  } catch (err) {
    console.error("student/commute GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load commute preferences.", 500);
  }
}

async function handlePatch(req: NextRequest, ctx: { auth: AuthContext }) {
  try {
    const body = (await req.json().catch(() => null)) as {
      mode?: unknown;
      address?: unknown;
    } | null;
    if (!body) return fail("VALIDATION_ERROR", "JSON body required", 400);

    const mode = typeof body.mode === "string" ? body.mode : null;
    if (!mode || !MODES.includes(mode as (typeof MODES)[number])) {
      return fail("VALIDATION_ERROR", `mode must be one of: ${MODES.join(", ")}`, 400);
    }
    const address = typeof body.address === "string" ? body.address.trim().slice(0, 300) : "";

    const { rows } = await query<{ prefs: Record<string, unknown> }>(
      `INSERT INTO public.user_preference_overrides (user_id, prefs, updated_at)
       VALUES ($1::uuid, jsonb_build_object('commute', jsonb_build_object('mode', $2::text, 'address', $3::text)), now())
       ON CONFLICT (user_id) DO UPDATE SET
         prefs = user_preference_overrides.prefs || jsonb_build_object('commute', jsonb_build_object('mode', $2::text, 'address', $3::text)),
         updated_at = now()
       RETURNING prefs`,
      [ctx.auth.userId, mode, address],
    );

    const saved = (rows[0]?.prefs?.commute ?? { mode, address }) as { mode: string; address: string };
    return ok({ mode: saved.mode, address: saved.address });
  } catch (err) {
    console.error("student/commute PATCH:", err);
    return fail("INTERNAL_ERROR", "Failed to save commute preferences.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["student"],
});

export const PATCH = withMutationGuard(handlePatch, {
  requiredRole: ["student"],
  rateLimit: { keyPrefix: "student-commute", maxRequests: 30, windowMs: 60_000 },
});
