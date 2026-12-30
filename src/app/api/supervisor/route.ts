// src/app/api/supervisor/route.ts
// GET /api/supervisor/ — supervisor dashboard data.
// Supervisor role only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(
      `SELECT id, name, status, created_at
       FROM public.supervisor_assignments
       ORDER BY created_at DESC`
    ).catch(() => ({ rows: [] }));

    return ok({
      assignments: rows,
      count: rows.length,
    });
  } catch (err) {
    console.error("supervisor GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load supervisor data.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["supervisor", "admin", "sysadmin"],
});
