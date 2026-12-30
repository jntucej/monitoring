// src/app/api/principal/accreditation/export/route.ts
// GET /api/principal/accreditation/export — accreditation export data.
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
      `SELECT id, accreditation_body, status, submitted_at, documents
       FROM public.accreditation_records
       ORDER BY submitted_at DESC`
    ).catch(() => ({ rows: [] }));

    return ok({
      records: rows,
      count: rows.length,
      exportedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("principal/accreditation/export GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load accreditation data.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["principal"],
});
