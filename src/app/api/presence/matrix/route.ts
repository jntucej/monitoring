import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

/**
 * GET /api/presence/matrix — 5-role face-time + presence matrix.
 * Reads daily_face_time_ledger (migration 003). Targets from catalog faceTimePolicies.
 */
async function handleGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const url = new URL(req.url);
  const role = url.searchParams.get("role");
  const dept = url.searchParams.get("department");
  const date = url.searchParams.get("date") ?? new Date().toISOString().slice(0, 10);
  const rows = await query<{ candidate_type: string; department_code: string | null; person_id: string; first_in_at: string | null; last_out_at: string | null; net_face_time_mins: number; expected_target_mins: number | null; compliance_state: string }>(
    `SELECT candidate_type, department_code, person_id::text, first_in_at::text, last_out_at::text,
            net_face_time_mins, expected_target_mins, compliance_state
     FROM public.daily_face_time_ledger
     WHERE ledger_date = $1
       AND ($2::text IS NULL OR candidate_type = $2)
       AND ($3::text IS NULL OR department_code = $3)
     ORDER BY net_face_time_mins DESC LIMIT 500`,
    [date, role, dept],
  ).catch(() => ({ rows: [] }));
  return ok({ date, rows: rows.rows, policyVersion: "catalog-v1", freshnessTs: new Date().toISOString(), authorityScope: ctx.auth.role });
}

export const GET = withAuthorization(handleGet, {});
