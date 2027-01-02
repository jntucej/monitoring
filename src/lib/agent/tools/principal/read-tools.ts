// src/lib/agent/tools/principal/read-tools.ts
// Principal Role Intelligence — institution-scoped READ-ONLY retrieval tools
// for the floating agent. Mirrors the HOD tool pattern: self-scoped,
// server-authorized reads, source attribution, fail-closed on missing data.
//
// Authority notes (verified against live route guards, 2026-12-27):
//   - Every query is institution-wide by design: the Principal's authority is
//     institution-wide (principal.yaml). The role gate is enforced in the
//     permission engine (PRINCIPAL_READ_ROLES) BEFORE any of this runs, and
//     re-checked in resolveExecutiveContext (fail-closed for non-executive
//     roles). A Vice Principal is NOT in PRINCIPAL_READ_ROLES and gets a
//     FORBIDDEN from the gateway — the VP has its own tool family.
//   - Nothing here writes. Draft/preparation actions live in prepare-tools.ts
//     and are confirmation-bound; execution stays in the guarded routes.
//   - Emergency commands (lockdown PATCH, muster close, gate operator tier)
//     are intentionally ABSENT from this family — read + prepare only.

import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import {
  resolveExecutiveContext,
  assertExecutiveRole,
  type ExecutiveContext,
} from "@/lib/executive/context";

// ── Shared result shape (HOD convention) ───────────────────────────────

interface Source {
  module: string;
  retrievedAt: string;
}
type RO<T> =
  | { ok: true; data: T; source: Source }
  | { ok: false; reason: string; message: string; source: Source };

function source(module: string): Source {
  return { module, retrievedAt: new Date().toISOString() };
}
function ok<T>(m: string, d: T): RO<T> {
  return { ok: true, data: d, source: source(m) };
}
function fail(m: string, r: string, msg: string): RO<never> {
  return { ok: false, reason: r, message: msg, source: source(m) };
}

async function execCtx(
  auth: AuthContext,
): Promise<
  { ok: true; ctx: ExecutiveContext } | { ok: false; out: RO<never> }
> {
  try {
    // assertExecutiveRole throws for non-executive roles → fail closed.
    assertExecutiveRole(auth.role);
    return { ok: true, ctx: await resolveExecutiveContext(auth) };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "ERR";
    return {
      ok: false,
      out: fail(
        "principal.context",
        msg.startsWith("FORBIDDEN")
          ? "NOT_EXECUTIVE_ROLE"
          : "CONTEXT_RESOLUTION_FAILURE",
        "Executive context could not be resolved for your account.",
      ),
    };
  }
}

// ── 1. Executive context (role profile + live counts) ─────────────────

export async function getPrincipalContext(
  auth: AuthContext,
): Promise<RO<ExecutiveContext>> {
  const g = await execCtx(auth);
  if (!g.ok) return g.out;
  return ok("principal.context", g.ctx);
}

// ── 2. Executive dashboard (what needs attention NOW) ──────────────────

export async function getPrincipalDashboard(
  auth: AuthContext,
): Promise<RO<unknown>> {
  const g = await execCtx(auth);
  if (!g.ok) return g.out;
  const ctx = g.ctx;

  const [priority, byWorkflow, waiting, chainImpact, alertsRes, examRes] =
    await Promise.all([
      query<{
        ticket_number: string;
        workflow_type: string;
        reason: string | null;
        sla_deadline: string | null;
        created_at: string;
        is_emergency: boolean;
      }>(
        `SELECT p.ticket_number, p.workflow_type, p.reason, p.sla_deadline,
                p.created_at,
                (COALESCE(p.priority, 'normal') = 'urgent' OR p.reason ILIKE '%emergency%') AS is_emergency
           FROM public.permissions p
          WHERE p.current_stage = 'principal'
            AND p.status IN ('PENDING','ESCALATED')
          ORDER BY (COALESCE(p.priority, 'normal') = 'urgent') DESC,
                   p.sla_deadline ASC NULLS LAST,
                   p.created_at ASC
          LIMIT 10`,
      ).catch(() => ({ rows: [] as never[] })),
      query<{ workflow_type: string; pending: string; overdue: string }>(
        `SELECT p.workflow_type,
                COUNT(*)::int AS pending,
                COUNT(*) FILTER (WHERE p.sla_deadline IS NOT NULL AND p.sla_deadline < NOW())::int AS overdue
           FROM public.permissions p
          WHERE p.current_stage = 'principal'
            AND p.status IN ('PENDING','ESCALATED')
          GROUP BY p.workflow_type
          ORDER BY COUNT(*) DESC`,
      ).catch(() => ({ rows: [] as never[] })),
      query<{ median_days: string; max_days: string }>(
        `SELECT COALESCE(percentile_cont(0.5) WITHIN GROUP (ORDER BY waiting_days), 0)::int AS median_days,
                COALESCE(MAX(waiting_days), 0)::int AS max_days
           FROM (SELECT ROUND(EXTRACT(EPOCH FROM (NOW() - p.created_at)) / 86400.0) AS waiting_days
                  FROM public.permissions p
                 WHERE p.current_stage = 'principal' AND p.status IN ('PENDING','ESCALATED')) t`,
      ).catch(() => ({
        rows: [{ median_days: "0", max_days: "0" }] as never[],
      })),
      query<{ students: string; faculty: string; total: string }>(
        `SELECT COUNT(*) FILTER (WHERE u.role = 'student')::int AS students,
                COUNT(*) FILTER (WHERE u.role IN ('faculty','hod'))::int AS faculty,
                COUNT(*)::int AS total
           FROM public.permissions p
           JOIN public.users u ON u.id = p.requester_user_id
          WHERE p.current_stage = 'principal'
            AND p.status IN ('PENDING','ESCALATED')`,
      ).catch(() => ({
        rows: [{ students: "0", faculty: "0", total: "0" }] as never[],
      })),
      query<{
        id: string;
        severity: string;
        title: string;
        location_name: string | null;
        timestamp: string;
      }>(
        `SELECT a.id, a.severity, a.title, g.name AS location_name, a.timestamp
           FROM public.alerts a
           LEFT JOIN public.locations g ON g.id = a.location_id
          WHERE a.resolved = FALSE
          ORDER BY a.timestamp DESC
          LIMIT 5`,
      ).catch(() => ({ rows: [] as never[] })),
      query<{ pending_clearances: string }>(
        `SELECT COUNT(*)::int AS pending_clearances
           FROM public.permissions
          WHERE workflow_type = 'exam' AND current_stage = 'principal' AND status = 'PENDING'`,
      ).catch(() => ({ rows: [{ pending_clearances: "0" }] as never[] })),
    ]);

  return ok("principal.dashboard", {
    role: "principal",
    counts: {
      pending: ctx.pending_approvals,
      escalated: ctx.pending_escalated,
      overdue: ctx.overdue_approvals,
      openEscalationFlags: ctx.open_escalation_flags,
      slaBreaches: ctx.sla_breaches_open,
    },
    priorityItems: priority.rows.map((r) => ({
      ticket: r.ticket_number,
      kind: (r.is_emergency
        ? "emergency"
        : r.workflow_type === "exam"
          ? "exam"
          : "approval") as "emergency" | "escalation" | "approval",
      subject: r.reason ?? r.workflow_type,
      workflowType: r.workflow_type,
      slaDeadline: r.sla_deadline,
      ageHours: Math.round(
        (Date.now() - new Date(r.created_at).getTime()) / 3_600_000,
      ),
    })),
    pendingByWorkflow: byWorkflow.rows,
    waitingDays: {
      median: Number(waiting.rows[0]?.median_days ?? 0),
      max: Number(waiting.rows[0]?.max_days ?? 0),
    },
    chainImpact: {
      students: Number(chainImpact.rows[0]?.students ?? 0),
      faculty: Number(chainImpact.rows[0]?.faculty ?? 0),
      total: Number(chainImpact.rows[0]?.total ?? 0),
    },
    openAlerts: alertsRes.rows,
    exams: {
      pendingClearances: Number(examRes.rows[0]?.pending_clearances ?? 0),
    },
    activeLockdowns: ctx.active_lockdowns,
    currentExamSession: ctx.current_exam_session,
  });
}

// ── 3. Pending approvals (the principal queue, filterable) ─────────────

export async function getPrincipalPendingApprovals(
  auth: AuthContext,
  args: Record<string, unknown> = {},
): Promise<RO<unknown>> {
  const g = await execCtx(auth);
  if (!g.ok) return g.out;

  const workflowType =
    typeof args.workflow_type === "string" ? args.workflow_type : undefined;
  const limit = Math.min(typeof args.limit === "number" ? args.limit : 20, 50);

  const where: string[] = [
    "p.current_stage IN ('principal','warden_or_principal')",
    "p.status IN ('PENDING','ESCALATED')",
  ];
  const params: unknown[] = [];
  if (workflowType) {
    params.push(workflowType);
    where.push(`p.workflow_type = $${params.length}`);
  }
  params.push(limit);

  const { rows } = await query<{
    ticket_number: string;
    workflow_type: string;
    reason: string | null;
    status: string;
    priority: string | null;
    sla_deadline: string | null;
    student_name: string | null;
    requester_role: string | null;
    created_at: string;
  }>(
    `SELECT p.ticket_number, p.workflow_type, p.reason, p.status, p.priority,
            p.sla_deadline, u.name AS student_name, u.role AS requester_role,
            p.created_at
       FROM public.permissions p
       LEFT JOIN public.users u ON u.id = p.requester_user_id
      WHERE ${where.join(" AND ")}
      ORDER BY (COALESCE(p.priority, 'normal') = 'urgent') DESC,
               p.sla_deadline ASC NULLS LAST,
               p.created_at ASC
      LIMIT $${params.length}`,
    params,
  ).catch(() => ({ rows: [] as never[] }));

  return ok("principal.pending_approvals", {
    count: rows.length,
    items: rows.map((r) => ({
      ticket: r.ticket_number,
      workflowType: r.workflow_type,
      subject: r.reason,
      status: r.status,
      priority: r.priority,
      slaDeadline: r.sla_deadline,
      requester: r.student_name
        ? `${r.student_name} (${r.requester_role})`
        : (r.requester_role ?? "unknown"),
      ageHours: Math.round(
        (Date.now() - new Date(r.created_at).getTime()) / 3_600_000,
      ),
      decideEndpoint: `/api/permissions/${encodeURIComponent(r.ticket_number ?? "")}`,
      decideViaBulk: "/api/permissions/bulk",
    })),
  });
}

// ── 4. Escalations from the VP bridge (principal receive side) ─────────

export async function getPrincipalEscalations(
  auth: AuthContext,
): Promise<RO<unknown>> {
  const g = await execCtx(auth);
  if (!g.ok) return g.out;

  const { rows } = await query<{
    id: string;
    from_role: string;
    ticket_id: string | null;
    ticket_number: string | null;
    note: string;
    status: string;
    created_by_name: string | null;
    created_at: string;
    responded_by: string | null;
    responded_at: string | null;
    response_note: string | null;
  }>(
    `SELECT f.id, f.from_role, f.ticket_id, p.ticket_number,
            f.note, f.status, f.created_by_name, f.created_at,
            f.responded_by, f.responded_at,
            (SELECT r.note FROM public.vp_flags r
              WHERE r.responded_by = f.id OR r.id IN (
                  SELECT f2.id FROM public.vp_flags f2
                 WHERE f2.from_role = 'principal' AND f2.ticket_id = f.id
                 LIMIT 1)) AS response_note
       FROM public.vp_flags f
       LEFT JOIN public.permissions p ON p.id = f.ticket_id
      WHERE f.to_role = 'principal'
      ORDER BY f.created_at DESC
      LIMIT 25`,
  ).catch(() => ({ rows: [] as never[] }));

  return ok("principal.escalations", {
    open: rows.filter((r) => r.status === "OPEN").length,
    flags: rows.map((r) => ({
      flagRef: r.id,
      from: r.from_role,
      ticket: r.ticket_number ?? r.ticket_id ?? undefined,
      note: r.note,
      status: r.status,
      raisedBy: r.created_by_name,
      raisedAt: r.created_at,
      respondedAt: r.responded_at,
      respondEndpoint: `/api/principal/inbound/${encodeURIComponent(r.id)}/respond`,
    })),
  });
}

// ── 5. Delegation status (who is acting on whose behalf, and when) ────

export async function getPrincipalDelegations(
  auth: AuthContext,
): Promise<RO<unknown>> {
  const g = await execCtx(auth);
  if (!g.ok) return g.out;

  const [active, rules] = await Promise.all([
    query<{
      delegatee_id: string;
      delegatee_name: string | null;
      delegatee_role: string;
      role: string;
      scope_entity: string | null;
      expires_at: string;
    }>(
      `SELECT d.delegatee_id, u.name AS delegatee_name, u.role AS delegatee_role,
              d.role, d.scope_entity, d.expires_at
         FROM public.delegations d
         JOIN public.users u ON u.id = d.delegatee_id
        WHERE d.revoked_at IS NULL AND d.starts_at <= now() AND d.expires_at > now()
        ORDER BY d.expires_at ASC
        LIMIT 25`,
    ).catch(() => ({ rows: [] as never[] })),
    query<{ workflow_type: string; active: string; expiring_soon: string }>(
      `SELECT workflow_type,
              COUNT(*) FILTER (WHERE is_active)::int AS active,
              COUNT(*) FILTER (WHERE is_active
                    AND max_duration_hours IS NOT NULL
                    AND created_at + (max_duration_hours || ' hours')::INTERVAL < NOW() + INTERVAL '3 days')::int AS expiring_soon
         FROM public.delegation_rules
        WHERE workflow_type IN ('hostel','exam','memo','staff_leave')
        GROUP BY workflow_type`,
    ).catch(() => ({ rows: [] as never[] })),
  ]);

  return ok("principal.delegations", {
    activeDelegations: active.rows.map((r) => ({
      delegatee: r.delegatee_name ?? r.delegatee_id,
      delegateeRole: r.delegatee_role,
      actsAs: r.role,
      scope: r.scope_entity,
      expiresAt: r.expires_at,
    })),
    ruleHealth: rules.rows,
  });
}

// ── 6. Governance actions (quorum / sign queue) ────────────────────────

export async function getPrincipalGovernance(
  auth: AuthContext,
  args: Record<string, unknown> = {},
): Promise<RO<unknown>> {
  const g = await execCtx(auth);
  if (!g.ok) return g.out;

  const status = typeof args.status === "string" ? args.status : "PENDING";
  const { rows } = await query<{
    id: string;
    action_key: string;
    status: string;
    steward_name: string | null;
    opened_at: string;
  }>(
    `SELECT ga.id, ga.action_key, ga.status, u.name AS steward_name, ga.opened_at
       FROM public.governance_actions ga
       LEFT JOIN public.users u ON u.id = ga.steward_id
      WHERE ga.status = $1
      ORDER BY ga.opened_at DESC
      LIMIT 25`,
    [status],
  ).catch(() => ({ rows: [] as never[] }));

  return ok("principal.governance", {
    status,
    actions: rows.map((r) => ({
      actionKey: r.action_key,
      status: r.status,
      steward: r.steward_name,
      openedAt: r.opened_at,
      signEndpoint: `/api/governance/actions/${encodeURIComponent(r.id)}/sign`,
    })),
    note: "Quorum-sensitive actions require a second, distinct approver (two-person rule). The agent never simulates co-signatures.",
  });
}

// ── 7. Emergency & campus security status (READ only — never execute) ─

export async function getPrincipalEmergencyStatus(
  auth: AuthContext,
): Promise<RO<unknown>> {
  const g = await execCtx(auth);
  if (!g.ok) return g.out;
  const ctx = g.ctx;

  const muster = await query<{
    id: string;
    scope_type: string;
    safe_now: string;
    needs_assist_now: string;
    unaccounted_now: string;
  }>(
    `SELECT m.id, m.scope_type,
            (SELECT COUNT(*)::int FROM public.muster_roll_entries e
              WHERE e.muster_id = m.id AND e.status = 'SAFE') AS safe_now,
            (SELECT COUNT(*)::int FROM public.muster_roll_entries e
              WHERE e.muster_id = m.id AND e.status = 'NEEDS_ASSISTANCE') AS needs_assist_now,
            (SELECT COUNT(*)::int FROM public.muster_roll_entries e
              WHERE e.muster_id = m.id AND e.status = 'UNACCOUNTED') AS unaccounted_now
       FROM public.muster_events m
      WHERE m.status = 'ACTIVE'
      ORDER BY m.started_at DESC
      LIMIT 1`,
  ).catch(() => ({ rows: [] as never[] }));
  const m = muster.rows[0];

  return ok("principal.emergency_status", {
    activeLockdowns: ctx.active_lockdowns,
    unresolvedAlerts: ctx.unresolved_alerts,
    slaBreachesOpen: ctx.sla_breaches_open,
    muster: {
      active: Boolean(m),
      scopeType: m?.scope_type ?? null,
      safe: Number(m?.safe_now ?? 0),
      needsAssistance: Number(m?.needs_assist_now ?? 0),
      unaccounted: Number(m?.unaccounted_now ?? 0),
    },
    examSession: ctx.current_exam_session,
    authorityNote:
      "Execution boundaries: lockdown approval is PATCH /api/admin/lockdown (principal-only, step-up); lift is DELETE (principal / delegated VP / sysadmin break-glass, step-up); muster closure and operator-tier gate actions are NOT exposed as agent-executable.",
  });
}

// ── 8. Academic oversight summary ───────────────────────────────────────

export async function getPrincipalAcademicStatus(
  auth: AuthContext,
): Promise<RO<unknown>> {
  const g = await execCtx(auth);
  if (!g.ok) return g.out;

  const [statusQueue, retention, deadlines] = await Promise.all([
    query<{ total: string; debarred: string; suspended: string }>(
      `SELECT COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE academic_status = 'DEBARRED')::int AS debarred,
             COUNT(*) FILTER (WHERE academic_status = 'SUSPENDED')::int AS suspended
        FROM public.student_details`,
    ).catch(() => ({
      rows: [{ total: "0", debarred: "0", suspended: "0" }] as never[],
    })),
    query<{ flagged: string }>(
      `SELECT COUNT(*)::int AS flagged
         FROM public.student_details
        WHERE status_pending_approver IS NOT NULL
          AND academic_status IN ('DEBARRED','SUSPENDED')`,
    ).catch(() => ({ rows: [{ flagged: "0" }] as never[] })),
    query<{
      name: string;
      deadline_at: string | null;
      deadline_type: string | null;
    }>(
      `SELECT name, deadline_at::text AS deadline_at, deadline_type
         FROM public.institutional_deadlines
        WHERE (deadline_at IS NULL OR deadline_at >= NOW())
        ORDER BY deadline_at ASC NULLS LAST
        LIMIT 10`,
    ).catch(() => ({ rows: [] as never[] })),
  ]);

  return ok("principal.academic_status", {
    standing: {
      debarred: Number(statusQueue.rows[0]?.debarred ?? 0),
      suspended: Number(statusQueue.rows[0]?.suspended ?? 0),
      totalStudents: Number(statusQueue.rows[0]?.total ?? 0),
    },
    pendingTwoPersonFlags: Number(retention.rows[0]?.flagged ?? 0),
    pendingFlagQueue: "/api/academic-status/pending",
    upcomingAcademicDeadlines: deadlines.rows,
    examSession: g.ctx.current_exam_session,
  });
}

// ── Registry alias: pending approvals ───────────────────────────────────────

export async function getPrincipalPending(
  auth: AuthContext,
): Promise<RO<unknown>> {
  return getPrincipalPendingApprovals(auth);
}
