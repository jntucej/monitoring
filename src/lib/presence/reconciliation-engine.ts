/**
 * Reconciliation Evaluator (ECA worker logic).
 * Cross-checks IN_CAMPUS presence against roll calls/shift rosters.
 * Invoked on GATE_PUNCH / ATTENDANCE_COMMITTED / ATTENDANCE_LOCKED / SHIFT_CHECKIN,
 * and by the 1-minute ticker. Thresholds read from catalog — never hardcoded.
 */
import { withOutboxTransaction } from "@/lib/kernel/outbox";

export type AnomalyType =
  | "ON_CAMPUS_BUNKING" | "PROXY_RISK" | "UNAPPROVED_MIDDAY_EXIT"
  | "LATE_CHECKIN" | "SHORT_SHIFT" | "UNCOVERED_POST" | "UNMATCHED_PUNCH";

export interface FaceTimePolicy {
  candidateType: string;
  arrivalCutoffTime: string;
  graceMins: number;
  bunkingGraceMins: number;
  expectedDailyMins: number;
  proxyDetectionEnabled: boolean;
}

function minsBetween(a: string, b: string) {
  return Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
}

export async function upsertFlag(args: {
  tenantId: string; personId: string; candidateType: string; departmentCode?: string;
  flagDate: string; anomalyType: AnomalyType; severity?: string; evidence: Record<string, unknown>;
  assignedRole?: string;
}) {
  await withOutboxTransaction(
    async (tx) => {
      await tx.query(
        `INSERT INTO public.presence_reconciliation_flags
           (tenant_id, person_id, candidate_type, department_code, flag_date, anomaly_type, severity, evidence_json, assigned_role)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9)
         ON CONFLICT DO NOTHING`,
        [args.tenantId, args.personId, args.candidateType, args.departmentCode ?? null, args.flagDate,
         args.anomalyType, args.severity ?? "MEDIUM", JSON.stringify(args.evidence), args.assignedRole ?? null],
      );
    },
    { tenantId: args.tenantId, eventType: "RECONCILIATION_FLAG_RAISED", payload: { personId: args.personId, anomalyType: args.anomalyType, flagDate: args.flagDate } },
    undefined,
    { tenantId: args.tenantId, actorId: "system", actorRole: "SYSTEM", actionKey: "reconciliation.raise", payloadSnapshot: { anomalyType: args.anomalyType, personId: args.personId } },
  );
}

export async function clearFlags(args: { tenantId: string; personId: string; flagDate: string; types: AnomalyType[]; note?: string }) {
  await withOutboxTransaction(
    async (tx) => {
      await tx.query(
        `UPDATE public.presence_reconciliation_flags
            SET status = 'RESOLVED', resolved_at = NOW(), resolution_note = $4
          WHERE tenant_id = $1 AND person_id = $2::uuid AND flag_date = $3::date AND anomaly_type = ANY($5) AND status IN ('OPEN','FORWARDED')`,
        [args.tenantId, args.personId, args.flagDate, args.note ?? "auto-cleared by reconciliation evaluator", args.types],
      );
    },
    { tenantId: args.tenantId, eventType: "RECONCILIATION_FLAG_CLEARED", payload: { personId: args.personId, flagDate: args.flagDate, types: args.types } },
  );
}

export async function evaluateCandidate(args: {
  tenantId: string; personId: string; candidateType: "STUDENT" | "FACULTY" | "STAFF" | "WORKER" | "OPERATOR";
  departmentCode?: string; flagDate: string; policy: FaceTimePolicy;
  presentAtGate: boolean; periodMarkedAbsent: boolean; periodPresent: boolean;
  firstInAt?: string | null; cutoff?: string;
}) {
  const p = args.policy;
  if (args.candidateType === "STUDENT" && args.presentAtGate && args.periodMarkedAbsent) {
    await upsertFlag({
      tenantId: args.tenantId, personId: args.personId, candidateType: args.candidateType,
      departmentCode: args.departmentCode, flagDate: args.flagDate, anomalyType: "ON_CAMPUS_BUNKING",
      severity: "HIGH", assignedRole: "FACULTY_ADVISOR",
      evidence: { presentAtGate: true, periodMarkedAbsent: true },
    });
    return;
  }
  if (args.candidateType === "STUDENT" && p.proxyDetectionEnabled && args.periodPresent && !args.presentAtGate) {
    await upsertFlag({
      tenantId: args.tenantId, personId: args.personId, candidateType: args.candidateType,
      departmentCode: args.departmentCode, flagDate: args.flagDate, anomalyType: "PROXY_RISK",
      severity: "CRITICAL", assignedRole: "SUBJECT_FACULTY",
      evidence: { periodPresent: true, presentAtGate: false },
    });
    return;
  }
  if (args.candidateType !== "STUDENT" && args.firstInAt && args.cutoff) {
    const lateMins = minsBetween(args.cutoff, args.firstInAt);
    if (lateMins > p.graceMins) {
      await upsertFlag({
        tenantId: args.tenantId, personId: args.personId, candidateType: args.candidateType,
        departmentCode: args.departmentCode, flagDate: args.flagDate, anomalyType: "LATE_CHECKIN",
        severity: lateMins > p.graceMins * 2 ? "HIGH" : "MEDIUM", assignedRole: "SUPERVISOR",
        evidence: { firstInAt: args.firstInAt, cutoff: args.cutoff, lateMins },
      });
      return;
    }
  }
  await clearFlags({ tenantId: args.tenantId, personId: args.personId, flagDate: args.flagDate, types: ["ON_CAMPUS_BUNKING", "PROXY_RISK", "LATE_CHECKIN"] });
}
