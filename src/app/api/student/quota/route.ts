// src/app/api/student/quota/route.ts
// GET /api/student/quota — real quota usage derived from location_passes.
// Returns ok([{ key: "outpass", used }]) matching QuotaCard's consumer
// (`(body?.data ?? []).find(x => x.key === config.quotaKey)`).

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handleGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query<{ used: string }>(
      `SELECT COUNT(*)::text AS used
         FROM public.location_passes
        WHERE user_id = $1::uuid
          AND to_datetime >= date_trunc('month', now())
          AND final_status <> 'REJECTED'`,
      [ctx.auth.userId],
    );

    const used = Number(rows[0]?.used ?? 0);
    return ok([{ key: "outpass", used }]);
  } catch (err) {
    console.error("student/quota GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load quota.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["student"],
});
