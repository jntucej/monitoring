// src/app/api/student/outpass-defaults/route.ts
// GET /api/student/outpass-defaults — default outpass configuration for the
// authenticated student. Student role only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handleGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  const userId = ctx.auth.userId;
  try {
    const { rows } = await query(
      `SELECT o.id, o.default_reason, o.default_duration_hours,
              o.allowed_gates, o.requires_guardian_consent,
              o.max_outpasses_per_month, o.is_active
       FROM public.student_outpass_defaults o
       WHERE o.user_id = $1 AND o.is_active = true
       ORDER BY o.created_at DESC
       LIMIT 1`,
      [userId]
    ).catch((err) => {
      log.error({ msg: "student.outpass.defaults.query.failed", err: String(err) });
      return { rows: [] as never[] };
    });

    const def = rows.length > 0 ? rows[0] : null;

    return ok({
      hasDefaults: def ? true : false,
      defaultReason: def?.default_reason ?? null,
      defaultDurationHours: def?.default_duration_hours ?? null,
      allowedGates: def?.allowed_gates ?? [],
      requiresGuardianConsent: def?.requires_guardian_consent ?? false,
      maxOutpassesPerMonth: def?.max_outpasses_per_month ?? null,
    });
  } catch (err) {
    console.error("student/outpass-defaults GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load outpass defaults.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["student"],
});
