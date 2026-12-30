// src/app/api/principal/policies/route.ts
// GET /api/principal/policies — principal policies.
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
      `SELECT id, policy_name, policy_type, scope, status, created_at
       FROM public.policies
       ORDER BY created_at DESC`
    ).catch(() => ({ rows: [] }));

    return ok({
      policies: rows,
      count: rows.length,
    });
  } catch (err) {
    console.error("principal/policies GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load policies.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["principal"],
});
