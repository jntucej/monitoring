// src/app/api/admin/minidriftpill/route.ts
// GET /api/admin/minidriftpill — drift indicator for admin widgets.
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
      `SELECT count(*) as drift_count
       FROM public.activity_log
       WHERE created_at > now() - interval '24 hours'
         AND action LIKE '%drift%'`
    ).catch(() => ({ rows: [{ drift_count: 0 }] }));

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
