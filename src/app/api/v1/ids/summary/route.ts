// src/app/api/v1/ids/summary/route.ts
// GET /api/v1/ids/summary — institutional ID coverage summary.
// Admin/sysadmin only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query<{ total: number; with_unique_id: number }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE unique_id IS NOT NULL AND unique_id <> '')::int AS with_unique_id
         FROM public.users
        WHERE deleted_at IS NULL`,
    );

    return ok({
      totalIds: Number(rows[0]?.total ?? 0),
      assignedIds: Number(rows[0]?.with_unique_id ?? 0),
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
