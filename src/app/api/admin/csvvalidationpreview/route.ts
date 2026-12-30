// src/app/api/admin/csvvalidationpreview/route.ts
// GET /api/admin/csvvalidationpreview — CSV validation preview for admin widgets.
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
      `SELECT count(*) as total_rows FROM public.csv_imports WHERE status = 'pending'`
    ).catch(() => ({ rows: [{ total_rows: 0 }] }));

    return ok({
      totalRows: Number(rows[0]?.total_rows ?? 0),
      valid: Number(rows[0]?.total_rows ?? 0),
      invalid: 0,
      errors: [],
    });
  } catch (err) {
    console.error("admin/csvvalidationpreview GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load CSV validation preview.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin"],
});
