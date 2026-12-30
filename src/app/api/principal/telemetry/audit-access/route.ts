// src/app/api/principal/telemetry/audit-access/route.ts
// GET /api/principal/telemetry/audit-access — audit access telemetry.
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
      `SELECT id, action, actor, resource, timestamp
       FROM public.audit_log
       WHERE action LIKE '%audit%'
       ORDER BY timestamp DESC
       LIMIT 100`
    ).catch(() => ({ rows: [] }));

    return ok({
      auditAccess: rows,
      count: rows.length,
    });
  } catch (err) {
    console.error("principal/telemetry/audit-access GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load audit access telemetry.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["principal"],
});
