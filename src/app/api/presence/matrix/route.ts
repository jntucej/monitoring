import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { getIstDateString } from "@/server/policy/dates";
import type { AuthContext } from "@/lib/authContext";

/**
 * GET /api/presence/matrix — 5-role presence matrix.
 * Reads daily_face_time_ledger (migration 003). Targets from catalog faceTimePolicies.
 *
 * The ledger is a per-day population metric: a row only exists for a
 * candidate_type/department once face-time accounting has run for that date.
 * An empty result therefore means "no ledger data for this day", not
 * "zero people on campus".
 */
async function handleGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const url = new URL(req.url);
  const role = url.searchParams.get("role");
  const dept = url.searchParams.get("department");
  // Default to today's IST day (campus operating timezone), not UTC.
  const date = url.searchParams.get("date") ?? getIstDateString();
  const rows = await query<{ candidate_type: string; department_code: string | null; person_id: string; first_in_at: string | null; last_out_at: string | null; net_face_time_mins: number; expected_target_mins: number | null; compliance_state: string }>(
    `SELECT candidate_type, department_code, person_id::text, first_in_at::text, last_out_at::text,
            net_face_time_mins, expected_target_mins, compliance_state
     FROM public.daily_face_time_ledger
     WHERE ledger_date = $1
       AND ($2::text IS NULL OR candidate_type = $2)
       AND ($3::text IS NULL OR department_code = $3)
     ORDER BY net_face_time_mins DESC LIMIT 500`,
    [date, role, dept],
  ).catch((err) => {
    // Do not swallow the error into an empty array: callers need to
    // distinguish "ledger empty" from "query failed".
    console.error("presence/matrix: query failed:", (err as Error)?.message ?? err);
    throw err;
  });
  return ok({ date, rows: rows.rows, policyVersion: "catalog-v1", freshnessTs: new Date().toISOString(), authorityScope: ctx.auth.role });
}

export const GET = withAuthorization(handleGet, {});
