// src/app/api/admin/people/overview/route.ts
// GET /api/admin/people/overview — people/roster overview (alias for /api/admin/people).
// Admin/sysadmin only. Reads real public.users columns.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

type PersonRow = {
  id: string;
  unique_id: string | null;
  name: string | null;
  email: string;
  role: string;
  status: string;
  department_id: string | null;
  created_at: string;
  updated_at: string;
};

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query<PersonRow>(
      `SELECT id, unique_id, name, email, role, status, department_id, created_at, updated_at
       FROM public.users
       ORDER BY created_at DESC
       LIMIT 200`
    );

    return ok({
      count: rows.length,
      people: rows.map((row) => ({
        id: row.id,
        uniqueId: row.unique_id,
        email: row.email,
        name: row.name ?? row.email,
        role: row.role,
        status: row.status,
        departmentId: row.department_id,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        lastSignInAt: null,
      })),
    });
  } catch (err) {
    log.error({ msg: "admin.people.overview.query.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to load people overview.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});
