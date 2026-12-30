// src/app/api/principal/academic-council/route.ts
// GET /api/principal/academic-council — academic council summary for principal dashboard.
// Principal role only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query(
      `SELECT id, council_name, meeting_date, agenda, status, decisions,
              chaired_by, created_at
       FROM public.academic_council
       ORDER BY meeting_date DESC
       LIMIT 50`
    ).catch((err) => {
      log.error({ msg: "principal.academic.council.query.failed", err: String(err) });
      return { rows: [] as never[] };
    });

    return ok({
      count: rows.length,
      councils: rows.map((row: Record<string, unknown>) => ({
        id: row.id,
        councilName: row.council_name,
        meetingDate: row.meeting_date,
        agenda: row.agenda,
        status: row.status,
        decisions: row.decisions,
        chairedBy: row.chaired_by,
        createdAt: row.created_at,
      })),
    });
  } catch (err) {
    console.error("principal/academic-council GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load academic council.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["principal"],
});
