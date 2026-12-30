// src/app/api/principal/budget-and-grants/route.ts
// GET /api/principal/budget-and-grants — budget and grants data.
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
      `SELECT id, budget_name, amount, allocated, spent, fiscal_year, status
       FROM public.budgets
       ORDER BY fiscal_year DESC`
    ).catch(() => ({ rows: [] }));

    return ok({
      budgets: rows,
      count: rows.length,
    });
  } catch (err) {
    console.error("principal/budget-and-grants GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load budget data.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["principal"],
});
