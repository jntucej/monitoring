import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

/** GET /api/reconciliation/anomalies — list presence-reconciliation flags. */
async function handleGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const anomaly = new URL(req.url).searchParams.get("anomaly");
  const rows = await query(
    `SELECT id::text, person_id::text, candidate_type, department_code, flag_date::text,
            anomaly_type, severity, status, assigned_role, created_at::text
     FROM public.presence_reconciliation_flags
     WHERE ($1::text IS NULL OR anomaly_type = $1)
     ORDER BY created_at DESC LIMIT 500`,
    [anomaly],
  ).catch(() => ({ rows: [] }));
  return ok({ rows: rows.rows, freshnessTs: new Date().toISOString(), authorityScope: ctx.auth.role });
}

export const GET = withAuthorization(handleGet, {});
