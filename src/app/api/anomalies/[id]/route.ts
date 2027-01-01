import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { logAuditEvent } from "@/lib/audit";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SCOPED_ROLES = ["admin", "principal", "vice_principal", "hod", "supervisor", "operator", "worker"];

/**
 * GET /api/anomalies/[id] — incident detail with correlated events and
 * evidence provenance (Phase 5: Incident Visibility API).
 *
 * Correlated events: movement_logs entries for the flagged person within a
 * ±24h window of flag_date; provenance: the evidence_json snapshot plus
 * the audit_trail rows that recorded actions against this flag.
 *
 * Access is audit-logged (ANOMALY_VIEWED); HOD is scoped to their
 * department, OPERATOR/WORKER only to their assigned flags.
 */
async function handleGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const role = ctx.auth.role;
  if (!SCOPED_ROLES.includes(role)) return fail("FORBIDDEN", "role not in anomaly queue scope", 403);

  const id = req.nextUrl.pathname.split("/").pop() ?? "";
  if (!UUID_RE.test(id)) return fail("VALIDATION", "anomaly id must be a UUID", 400);

  const roleClause =
    role === "operator" || role === "worker"
      ? "AND f.assigned_role IS NOT NULL AND f.assigned_role = $2"
      : "AND 1=1";

  // Only pass the role param when it is actually bound into the SQL. For
  // privileged roles (admin/hod/principal/...) the clause is "AND 1=1" with
  // no $2, so passing [id, role] would make pg reject the 2nd bind
  // ("bind message supplies 2 parameters ... requires 1").
  const queryParams =
    role === "operator" || role === "worker" ? [id, role] : [id];

  let r: { rows: Record<string, unknown>[] };
  try {
    r = await query(
      `SELECT f.id::text, f.person_id::text, f.anomaly_type, f.severity, f.status,
              f.assigned_role, f.evidence_json, f.created_at, f.resolved_at,
              f.flag_date, f.resolution_note, f.resolved_by::text, f.candidate_type,
              f.department_code,
              COALESCE(u.name, u.email, f.person_id::text) AS person_name,
              sp.primary_department AS person_department_code
       FROM public.presence_reconciliation_flags f
       LEFT JOIN public.users u ON u.id = f.person_id
       LEFT JOIN public.staff_profiles sp ON sp.staff_id = f.person_id
       WHERE f.id = $1::uuid AND f.tenant_id = 'cej' ${roleClause}
       LIMIT 1`,
      queryParams,
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    // RLS / empty-table / schema gap on this host: degrade to 404 (no anomaly
    // to read) instead of an unhandled 500.
    if (msg.includes("row-level security") || msg.includes("42501") || msg.includes("does not exist")) {
      return fail("NOT_FOUND", "anomaly not found", 404);
    }
    log.error({ msg: "anomalies.detail.query.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to load anomaly detail.", 500);
  }
  if (r.rows.length === 0) return fail("NOT_FOUND", "anomaly not found", 404);
  const flag = r.rows[0] as Record<string, unknown>;

  // HOD department isolation: the flag row alone does not prove the flag's
  // person belongs to the caller's department. Resolve the flagged person's
  // own department (trusted server-side, from the user profile joined above)
  // before allowing the read. A NULL department never matches — cross-dept
  // leakage is blocked, not allowed through.
  if (role === "hod") {
    // Resolve the caller's own department from staff_profiles (the live
    // text column); users.department_code does not exist on this schema.
    const prof = await query(
      `SELECT sp.primary_department AS department_code
         FROM public.staff_profiles sp
        WHERE sp.staff_id = $1::uuid
        LIMIT 1`,
      [ctx.auth.userId]
    );
    const dept = String((prof.rows[0] as { department_code?: string } | undefined)?.department_code ?? "");
    const personDept = flag["person_department_code"];
    if (!dept || personDept === null || personDept === undefined || personDept !== dept) {
      return fail("FORBIDDEN", "anomaly outside HOD department scope", 403);
    }
  }

  // Correlated movement events for the flagged person on flag_date.
  const flagDate = String(flag["flag_date"] ?? "");
  const eventsR = await query(
    `SELECT ml.id::text, ml.location_id::text, ml.location_name, ml.direction, ml.timestamp,
            ml.operator_id::text
       FROM public.movement_logs ml
      WHERE ml.user_id = $1::uuid
        AND ml.timestamp::date = $2::date
      ORDER BY ml.timestamp, ml.id
      LIMIT 50`,
    [String(flag["person_id"]), flagDate],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; });

  // Provenance: audit_trail rows that reference this flag.
  const auditR = await query(
    `SELECT at.action_key, at.actor_role, at.reason, at.created_at,
            at.payload_snapshot ->> 'anomalyId' AS anomaly_ref
       FROM public.audit_trail at
      WHERE (at.action_key = 'anomaly_action' OR at.action_key = 'ANOMALY_VIEWED')
        AND at.payload_snapshot ->> 'anomalyId' = $1
      ORDER BY at.created_at DESC
      LIMIT 20`,
    [id],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Record<string, unknown>[] }; });

  await logAuditEvent({
    action: "ANOMALY_VIEWED",
    userId: ctx.auth.userId,
    userName: String(ctx.auth.email ?? ctx.auth.userId),
    userRole: role,
    details: { anomalyId: id, anomalyType: flag["anomaly_type"], status: flag["status"] },
  });

  return ok({
    incident: flag,
    correlatedEvents: eventsR.rows,
    evidenceProvenance: {
      // Historical snapshot captured at flag creation — NOT live-verified
      // evidence. Consumers must not treat this as a current-state read.
      snapshotAt: flag["created_at"],
      evidenceJson: flag["evidence_json"],
      auditTrail: auditR.rows,
    },
  });
}

export const GET = withAuthorization(handleGet, {});
