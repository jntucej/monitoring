// src/app/api/admin/minidriftpill/route.ts
// GET /api/admin/minidriftpill — config/schema drift events in the last 24h.
// Admin/sysadmin only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query<{ drift_count: number }>(
      `SELECT count(*)::int AS drift_count
         FROM public.audit_logs
        WHERE timestamp > now() - interval '24 hours'
          AND action ILIKE '%drift%'`,
    );

    return ok({
      driftCount: Number(rows[0]?.drift_count ?? 0),
      window: "24h",
    });
  } catch (err) {
    console.error("admin/minidriftpill GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load drift pill.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});
