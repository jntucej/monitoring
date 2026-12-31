// src/app/api/principal/people-register/route.ts
// GET /api/principal/people-register — unified people register from
// public.users (real `name` column, not the nonexistent full_name) joined to
// public.departments. Principal only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

interface PersonRow {
  id: string;
  name: string | null;
  email: string | null;
  role: string;
  department_id: string | null;
  department_name: string | null;
  status: string;
  unique_id: string | null;
  created_at: string | null;
}

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query<PersonRow>(
      `SELECT u.id, u.name, u.email, u.role, u.department_id,
              d.name AS department_name, u.status, u.unique_id,
              u.created_at::text AS created_at
         FROM public.users u
         LEFT JOIN public.departments d ON d.id = u.department_id
        WHERE u.deleted_at IS NULL
        ORDER BY u.name ASC NULLS LAST, u.id ASC
        LIMIT 1000`,
    );

    const byRole: Record<string, number> = {};
    for (const row of rows) {
      byRole[row.role] = (byRole[row.role] ?? 0) + 1;
    }

    const people = rows.map((r) => ({
      id: r.id,
      name: r.name,
      full_name: r.name,
      email: r.email,
      role: r.role,
      department_id: r.department_id,
      department_name: r.department_name,
      status: r.status,
      unique_id: r.unique_id,
      created_at: r.created_at,
    }));

    return ok({
      people,
      count: people.length,
      byRole,
    });
  } catch (err) {
    console.error("principal/people-register GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load people register.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["principal"],
});
