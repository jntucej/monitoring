// src/app/api/vp/departments/route.ts
// GET /api/vp/departments — VP departments listing.
// Principal/VP role only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(
      `SELECT id, name, code, head_id, created_at
       FROM public.departments
       ORDER BY name ASC`
    ).catch(() => ({ rows: [] }));

    return ok({
      departments: rows,
      count: rows.length,
    });
  } catch (err) {
    console.error("vp/departments GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load departments.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["vice_principal", "principal", "admin", "sysadmin"],
});
