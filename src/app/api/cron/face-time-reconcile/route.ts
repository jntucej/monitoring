import { NextRequest } from "next/server";
import { fail, ok } from "@/server/http/response";
import { requireCronAuth } from "@/server/http/cron-auth";
import { evaluateFaceTime, type FaceTimePolicy } from "@/lib/presence/reconciliation-engine";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";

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
  const unauthorized = requireCronAuth(req);
  if (unauthorized) return unauthorized;

  const today = new Date().toISOString().slice(0, 10);

  try {
    // Load active face-time policies from the catalog (zero-hardcoded).
    const policyRows = await query<{ record: FaceTimePolicy }>(
      `SELECT record FROM public.catalog_face_time_policies WHERE is_active`,
    );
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
    );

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
      } catch (err) {
        // Individual row failures must not block the sweep, but must be logged.
        log.error({ msg: "cron.face_time_reconcile.row.failed", personId: row.person_id, err: String(err) });
      }
    }

    return ok({ today, evaluated, flagged });
  } catch (err) {
    log.error({ msg: "cron.face_time_reconcile.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Face-time reconciliation sweep failed.", 500);
  }
}
