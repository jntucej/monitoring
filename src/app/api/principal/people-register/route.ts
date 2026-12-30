// src/app/api/principal/people-register/route.ts
// GET /api/principal/people-register — people register for principal.
// Principal only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(
      `SELECT id, full_name, email, role, department_id, status, created_at
       FROM public.users
       ORDER BY full_name ASC`
    ).catch(() => ({ rows: [] }));

    return ok({
      people: rows,
      count: rows.length,
    });
  } catch (err) {
    console.error("principal/people-register GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load people register.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["principal"],
});
