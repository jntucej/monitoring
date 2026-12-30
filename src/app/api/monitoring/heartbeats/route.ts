// src/app/api/monitoring/heartbeats/route.ts
// GET /api/monitoring/heartbeats — system heartbeat data.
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
      `SELECT id, service_name, status, last_heartbeat, created_at
       FROM public.heartbeats
       ORDER BY last_heartbeat DESC`
    ).catch(() => ({ rows: [] }));

    return ok({
      heartbeats: rows,
      count: rows.length,
    });
  } catch (err) {
    console.error("monitoring/heartbeats GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load heartbeats.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});
