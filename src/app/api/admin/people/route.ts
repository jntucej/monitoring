// src/app/api/admin/people/route.ts
// GET /api/admin/people — people/roster overview for admin composite modules.
// Admin/sysadmin only. Reads from public.users with role/scopes.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

const COLS = "id, email, full_name, role, status, department_id, created_at, last_sign_in_at";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(
      `SELECT ${COLS} FROM public.users ORDER BY created_at DESC LIMIT 200`
    ).catch((err) => {
      log.error({ msg: "admin.people.query.failed", err: String(err) });
      return { rows: [] as never[] };
    });

    return ok({
      count: rows.length,
      people: rows.map((row: Record<string, unknown>) => ({
        id: row.id,
        email: row.email,
        name: row.full_name,
        role: row.role,
        status: row.status,
        departmentId: row.department_id,
        createdAt: row.created_at,
        lastSignInAt: row.last_sign_in_at,
      })),
    });
  } catch (err) {
    console.error("admin/people GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load people roster.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});
