import { NextRequest } from "next/server";
import { ok } from "@/server/http/response";
import { evaluateFaceTime, type FaceTimePolicy } from "@/lib/presence/reconciliation-engine";
import { query } from "@/lib/postgres";

/**
 * GET /api/cron/face-time-reconcile — 1-minute sweep.
 *
 * Re-evaluates active face-time ledger rows against the catalog
 * face-time policy and flags ON_CAMPUS_BUNKING / PROXY_RISK /
 * LATE_CHECKIN. Idempotent per (person, day, type).
 *
 * Protected by CRON_SECRET when set.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.get("x-cron-secret") !== secret) {
    return ok({ skipped: true, reason: "unauthorized" }, 401);
  }

  const today = new Date().toISOString().slice(0, 10);

  // Load active face-time policies from the catalog (zero-hardcoded).
  const policyRows = await query<{ record: FaceTimePolicy }>(
    `SELECT record FROM public.catalog_face_time_policies WHERE is_active`,
  ).catch(() => ({ rows: [] }));
  const policies: Record<string, FaceTimePolicy> = {};
  for (const p of policyRows.rows) {
    policies[p.record.candidateType] = p.record;
  }

  // Active = ledger row touched in the last 30 minutes.
  const active = await query<{
    person_id: string;
    candidate_type: string;
    department_code: string | null;
    current_presence_state: string;
  }>(
    `SELECT person_id::text, candidate_type, department_code, current_presence_state
       FROM public.daily_face_time_ledger
      WHERE ledger_date = $1::date AND updated_at > NOW() - INTERVAL '30 minutes'
      ORDER BY updated_at DESC LIMIT 500`,
    [today],
  ).catch(() => ({ rows: [] }));

  let evaluated = 0;
  let flagged = 0;
  for (const row of active.rows) {
    const policy = policies[row.candidate_type];
    if (!policy) continue;
    try {
      const result = await evaluateFaceTime({
        tenantId: "cej",
        personId: row.person_id,
        candidateType: row.candidate_type as "STUDENT" | "FACULTY" | "STAFF" | "WORKER" | "OPERATOR",
        departmentCode: row.department_code ?? undefined,
        flagDate: today,
        policy,
        presentAtGate: row.current_presence_state === "IN_CAMPUS",
      });
      evaluated++;
      if (result) flagged++;
    } catch {
      /* individual row failures must not block the sweep */
    }
  }

  return ok({ today, evaluated, flagged });
}
