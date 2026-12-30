// src/app/api/records/me/export/route.ts
// GET /api/records/me/export — export own records.
// Authenticated users only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handleGet(_req: NextRequest, ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(
      `SELECT id, record_type, record_data, created_at
       FROM public.user_records
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [ctx.auth.userId]
    ).catch(() => ({ rows: [] }));

    return ok({
      records: rows,
      count: rows.length,
      exportedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("records/me/export GET:", err);
    return fail("INTERNAL_ERROR", "Failed to export records.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["student", "faculty", "admin", "sysadmin", "principal", "hod"],
});
