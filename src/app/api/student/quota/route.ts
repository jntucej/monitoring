// src/app/api/student/quota/route.ts
// GET /api/student/quota — student quota information.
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
      `SELECT quota_type, total_quota, used_quota, remaining_quota, reset_date
       FROM public.student_quotas
       WHERE student_id = $1`,
      [ctx.auth.userId]
    ).catch(() => ({ rows: [] }));

    return ok({
      quotas: rows,
      count: rows.length,
    });
  } catch (err) {
    console.error("student/quota GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load quota.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["student"],
});
