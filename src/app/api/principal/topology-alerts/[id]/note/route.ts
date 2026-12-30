// src/app/api/principal/topology-alerts/[id]/note/route.ts
// GET /api/principal/topology-alerts/[id]/note — topology alert note.
// Principal only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

function idFromPath(req: NextRequest): string | null {
  const m = req.nextUrl.pathname.match(/\/api\/principal\/topology-alerts\/([^/]+)\/note/);
  return m?.[1] ?? null;
}

async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const alertId = idFromPath(req);
    if (!alertId) {
      return fail("VALIDATION", "alert id not found in path", 400);
    }

    const { rows } = await query(
      `SELECT note, created_by, created_at
       FROM public.topology_alert_notes
       WHERE alert_id = $1
       ORDER BY created_at DESC`,
      [alertId]
    ).catch(() => ({ rows: [] }));

    return ok({
      alertId,
      notes: rows,
      count: rows.length,
    });
  } catch (err) {
    console.error("principal/topology-alerts/[id]/note GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load topology alert notes.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["principal"],
});
export const POST = withAuthorization(handleGet, {
  requiredRole: ["principal"],
});
