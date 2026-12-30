// src/app/api/student/commute/route.ts
// GET /api/student/commute — student commute details.
// Student only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handleGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(
      `SELECT id, route_name, pickup_point, drop_point, time_slot, status
       FROM public.student_commute
       WHERE student_id = $1`,
      [ctx.auth.userId]
    ).catch(() => ({ rows: [] }));

    return ok({
      commute: rows.length > 0 ? rows[0] : null,
      count: rows.length,
    });
  } catch (err) {
    console.error("student/commute GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load commute details.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["student"],
});
