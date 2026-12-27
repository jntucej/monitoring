// src/lib/executive/context.ts
// Shared role-context resolver for the two institutional leadership roles —
// Principal (`principal`) and Vice Principal (`vice_principal`) — plus the
// admin/sysadmin operator surface.
//
// Design rules (enforced, not documented-away):
//   - FAILS CLOSED for anyone who is not principal / vice_principal / admin /
//     sysadmin. A faculty member with a "senior" title string does NOT get an
//     executive context.
//   - The LLM never decides authorization: this resolver is invoked only from
//     server-side tool handlers that already ran canInvokeAgentTool() role
//     gating. It re-checks the role here as a second, independent gate.
//   - Vice Principal context is explicitly NOT a superset of Principal
//     context: `stage` (the approval stage the role owns) and
//     `vp_delegated_active` (an active, un-expired delegation permitting the
//     VP to act for the Principal — re-checked live, never cached in the
//     conversation) are role-specific fields.
//   - Context is computed per call; when identity, delegations, or permissions
//     change, the next call reflects it. Nothing here is memoized per session.

import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { hasActiveDelegation } from "@/lib/institutional/workflow";

/** Roles that may resolve an executive context. Admin/sysadmin are the
 *  operator surface (they own the consoles the executive roles act through);
 *  they are institution-wide by nature and are explicitly allowed. */
export const EXECUTIVE_ROLES = [
  "principal",
  "vice_principal",
  "admin",
  "sysadmin",
] as const;

export type ExecutiveRole = (typeof EXECUTIVE_ROLES)[number];

/** The approval stage a role owns in the permissions chain. principal/VP
 *  own distinct stages — sharing the agent does NOT merge the stages. */
export type ExecutiveStage = "principal" | "vice_principal";

export interface ExecutiveContext {
  role: ExecutiveRole;
  /** The permissions stage this role's queue belongs to. */
  stage: ExecutiveStage;
  /** VP only: whether an active, un-expired delegation lets this user act
   *  for the Principal (e.g. lockdown lift). false for principal/admin/
   *  sysadmin and for a VP without a live delegation. */
  vp_delegated_active: boolean;
  pending_approvals: number;
  pending_escalated: number;
  overdue_approvals: number;
  /** vp_flags addressed to this role that are still OPEN. */
  open_escalation_flags: number;
  /** ACKNOWLEDGED/RESPONDED flags in the last 7 days (history, not live work). */
  recent_responded_flags: number;
  /** ACTIVE lockdown rules currently enforced campus-wide or on a scope. */
  active_lockdowns: Array<{
    scope_type: string;
    direction: string;
    public_message: string | null;
    expires_at: string | null;
  }>;
  /** Unresolved campus security alerts (all severities, newest first cap). */
  unresolved_alerts: Array<{
    severity: string;
    title: string;
    location: string | null;
    timestamp: string;
  }>;
  /** Open deadline_watches past their due time (breached or due-now). */
  sla_breaches_open: number;
  /** Upcoming institutional deadlines in the active queue. */
  upcoming_deadlines: Array<{ name: string; deadline_type: string | null; deadline_at: string | null }>;
  /** The next/upcoming exam session, derived from exam_schedule; null =
   *  unknown (no scheduled dates ahead — not fabricated). */
  current_exam_session: { exam_type: string | null; exam_date: string | null } | null;
  /** The institution's current academic year (authoritative
   *  academic_years.is_current); null when the registry has no current year. */
  current_academic_year: { code: string; start_date: string; end_date: string } | null;
  retrieved_at: string;
}

/** Fail-closed role gate. Throws FORBIDDEN-style for non-executive roles. */
export function assertExecutiveRole(role: string): ExecutiveRole {
  if (!(EXECUTIVE_ROLES as readonly string[]).includes(role)) {
    throw new Error(
      `FORBIDDEN: role '${role}' has no executive context (principal/vice_principal/admin/sysadmin only)`,
    );
  }
  return role as ExecutiveRole;
}

function stageFor(role: ExecutiveRole): ExecutiveStage {
  return role === "principal" ? "principal" : "vice_principal";
}

/** Resolve the full executive context for an authenticated user.
 *  Every sub-query fails soft (rows: [] on error) so a degraded subsystem
 *  never blocks the others — but the ROLE GATE ABOVE NEVER fails soft. */
export async function resolveExecutiveContext(auth: AuthContext): Promise<ExecutiveContext> {
  const role = assertExecutiveRole(auth.role);
  const stage = stageFor(role);

  const [
    approvals,
    escalationFlags,
    lockdowns,
    alerts,
    slaBreaches,
    deadlines,
    examSession,
    academicYear,
  ] = await Promise.all([
    // Pending approval counts at this role's own stage.
    query<{ pending: string; escalated: string; overdue: string }>(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'PENDING') AS pending,
         COUNT(*) FILTER (WHERE status = 'ESCALATED') AS escalated,
         COUNT(*) FILTER (WHERE status IN ('PENDING','ESCALATED')
               AND sla_deadline IS NOT NULL AND sla_deadline < NOW())
       FROM public.permissions
       WHERE current_stage = $1`,
      [stage],
    ).catch(() => ({ rows: [{ pending: "0", escalated: "0", overdue: "0" }] as Array<{ pending: string; escalated: string; overdue: string }> })),

    // Escalation bridge: flags raised TO this role. principal sees VP's
    // flags (from_role vice_principal); the VP's own GET surface is the
    // shared /api/vp/bridge read — here we count flags addressed to the
    // role's stage so each role sees its own queue, not the other's.
    query<{ open: string; responded7d: string }>(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'OPEN') AS open,
         COUNT(*) FILTER (WHERE status IN ('ACKNOWLEDGED','RESPONDED')
               AND responded_at >= NOW() - INTERVAL '7 days') AS responded7d
       FROM public.vp_flags
       WHERE to_role = $1`,
      [stage === "principal" ? "principal" : "vice_principal"],
    ).catch(() => ({ rows: [{ open: "0", responded7d: "0" }] as Array<{ open: string; responded7d: string }> })),

    // Active (enforceable) lockdown rules — PENDING_PRINCIPAL is not active.
    query<{ data: Record<string, unknown>; created_at: string }>(
      `SELECT data FROM public.lockdown_broadcasts
       WHERE data->>'status' = 'ACTIVE'
          OR (data->>'status' IS NULL)
       ORDER BY created_at DESC LIMIT 10`,
      [],
    ).catch(() => ({ rows: [] as Array<{ data: Record<string, unknown>; created_at: string }> })),

    // Unresolved alerts, joined to locations for a human-readable place name.
    query<{ severity: string; title: string; location_name: string | null; timestamp: string }>(
      `SELECT a.severity, a.title, g.name AS location_name, a.timestamp
       FROM public.alerts a
       LEFT JOIN public.locations g ON g.id = a.location_id
       WHERE a.resolved = FALSE
       ORDER BY a.timestamp DESC
       LIMIT 10`,
      [],
    ).catch(() => ({ rows: [] as Array<{ severity: string; title: string; location_name: string | null; timestamp: string }> })),

    // Breached / due-now SLA watches.
    query<{ n: string | number }>(
      `SELECT COUNT(*) AS n
       FROM public.deadline_watches
       WHERE status = 'OPEN' AND due_at <= NOW()`,
    ).catch(() => ({ rows: [{ n: "0" }] as Array<{ n: string | number }> })),

    // Upcoming institutional deadlines (active queue).
    query<{ name: string; deadline_type: string | null; deadline_at: string | null }>(
      `SELECT name, deadline_type, deadline_at::text AS deadline_at
       FROM public.institutional_deadlines
       WHERE (deadline_at IS NULL OR deadline_at >= NOW())
       ORDER BY deadline_at ASC NULLS LAST
       LIMIT 15`,
    ).catch(() => ({ rows: [] as Array<{ name: string; deadline_type: string | null; deadline_at: string | null }> })),

    // Current exam session, derived from the schedule (not assumed).
    query<{ exam_type: string | null; exam_date: string | null }>(
      `SELECT exam_type, exam_date::text AS exam_date
         FROM public.exam_schedule
        WHERE exam_date >= CURRENT_DATE
        ORDER BY exam_date ASC
        LIMIT 1`,
    ).catch(() => ({ rows: [] as Array<{ exam_type: string | null; exam_date: string | null }> })),

    // Current academic year (authoritative academic_years.is_current).
    query<{ code: string; start_date: string; end_date: string }>(
      `SELECT code, start_date::text AS start_date, end_date::text AS end_date
         FROM public.academic_years
        WHERE is_current = TRUE
        LIMIT 1`,
    ).catch(() => ({ rows: [] as Array<{ code: string; start_date: string; end_date: string }> })),
  ]);

  const activeLockdowns = (lockdowns.rows ?? [])
    .map((r) => {
      const d = r.data ?? {};
      return {
        scope_type: (d.scope_type as string | undefined) ?? "campus",
        direction: (d.direction as string | undefined) ?? "BOTH",
        public_message:
          (d.public_message as string | null) ?? (d.message as string | null) ?? null,
        expires_at: (d.expires_at as string | null) ?? null,
      };
    })
    .filter((l) => l.scope_type || l.public_message || l.direction !== "BOTH");

  // VP-only: is there a live delegation letting this user act for Principal?
  let vpDelegatedActive = false;
  if (role === "vice_principal") {
    const deleg = await hasActiveDelegation(auth.userId, "vice_principal", null).catch(
      () => ({ active: false } as { active: boolean }),
    );
    vpDelegatedActive = Boolean(deleg.active);
  }

  return {
    role,
    stage,
    vp_delegated_active: vpDelegatedActive,
    pending_approvals: Number(approvals.rows[0]?.pending ?? 0),
    pending_escalated: Number(approvals.rows[0]?.escalated ?? 0),
    overdue_approvals: Number(approvals.rows[0]?.overdue ?? 0),
    open_escalation_flags: Number(escalationFlags.rows[0]?.open ?? 0),
    recent_responded_flags: Number(escalationFlags.rows[0]?.responded7d ?? 0),
    active_lockdowns: activeLockdowns,
    unresolved_alerts: (alerts.rows ?? []).map((a) => ({
      severity: a.severity,
      title: a.title,
      location: a.location_name,
      timestamp: a.timestamp,
    })),
    sla_breaches_open: Number(slaBreaches.rows[0]?.n ?? 0),
    upcoming_deadlines: deadlines.rows ?? [],
    current_exam_session:
      examSession.rows && examSession.rows.length > 0 ? examSession.rows[0] : null,
    current_academic_year:
      academicYear.rows && academicYear.rows.length > 0 ? academicYear.rows[0] : null,
    retrieved_at: new Date().toISOString(),
  };
}
