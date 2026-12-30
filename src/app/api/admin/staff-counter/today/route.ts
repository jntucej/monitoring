// src/app/api/admin/staff-counter/today/route.ts
// GET /api/admin/staff-counter/today — staff counter for today.
// Admin/sysadmin only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(
      `SELECT count(*) as staff_count FROM public.users WHERE role IN ('faculty', 'staff')`
    ).catch(() => ({ rows: [{ staff_count: 0 }] }));

    return ok({
      staffCount: Number(rows[0]?.staff_count ?? 0),
      date: new Date().toISOString().split("T")[0],
    });
  } catch (err) {
    console.error("admin/staff-counter/today GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load staff counter.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});
