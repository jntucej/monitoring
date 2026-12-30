// src/app/api/v1/ids/summary/route.ts
// GET /api/v1/ids/summary — ID summary.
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
      `SELECT count(*) as total FROM public.users`
    ).catch(() => ({ rows: [{ total: 0 }] }));

    return ok({
      totalIds: Number(rows[0]?.total ?? 0),
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("v1/ids/summary GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load ID summary.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});
