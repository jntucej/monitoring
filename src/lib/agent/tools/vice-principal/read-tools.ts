// src/lib/agent/tools/vice-principal/read-tools.ts
// Vice Principal Role Intelligence — deputy-governance READ-ONLY retrieval
// tools for the floating agent.
//
// Authority notes (verified against live route guards, 2026-12-27):
//   - The VP's approval stage is 'vice_principal' (distinct from the
//     Principal's 'principal' stage) — the agent resolves each role's own
//     queue and never merges the two.
//   - The VP sees Principal-side bridge history only through the shared
//     bridge read (GET /api/vp/bridge), which the live guard permits; the
//     Principal's private decisions remain Principal-scoped.
//   - A lifted lockdown is NOT a VP capability: a VP may only lift while an
//     active delegation is on record (context.vp_delegated_active).
//   - Nothing in this family writes; drafts live in prepare-tools.ts and are
//     confirmation-bound.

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

async function vpCtx(auth: AuthContext): Promise<
  | { ok: true; ctx: ExecutiveContext }
  | { ok: false; out: RO<never> }
> {
  try {
    // VP-specific: the VP read family is for vice_principal (and the
    // admin/sysadmin operator surface) — NOT for the principal, who has
    // their own family. Fail closed on any other role.
    const r = assertExecutiveRole(auth.role);
    if (r === "principal") {
      return {
        ok: false,
        out: fail(
          "vp.context",
          "ROLE_MISMATCH",
          "The Principal has a dedicated executive tool family; vice-principal tools are for the Vice Principal (or the admin/sysadmin operator surface).",
        ),
      };
    }
    return { ok: true, ctx: await resolveExecutiveContext(auth) };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "ERR";
    return {
      ok: false,
      out: fail(
        "vp.context",
        msg.startsWith("FORBIDDEN") ? "NOT_EXECUTIVE_ROLE" : "CONTEXT_RESOLUTION_FAILURE",
        "Vice Principal context could not be resolved for your account.",
      ),
    };
  }
}

// ── 1. VP context (delegation state + live counts) ─────────────────────

export async function getVpContext(auth: AuthContext): Promise<RO<ExecutiveContext>> {
  const g = await vpCtx(auth);
  if (!g.ok) return g.out;
  return ok("vp.context", g.ctx);
}

// ── 2. VP dashboard (academic + operational command center) ────────────

export async function getVpDashboard(auth: AuthContext): Promise<RO<unknown>> {
  const g = await vpCtx(auth);
  if (!g.ok) return g.out;
  const ctx = g.ctx;

  const [priority, examDay, hostellerRes] = await Promise.all([
    query<{
      ticket_number: string;
      status: string;
      workflow_type: string;
      reason: string | null;
      student_name: string | null;
      sla_deadline: string | null;
      created_at: string;
    }>(
      `SELECT p.ticket_number, p.status, p.workflow_type, p.reason,
              u.name AS student_name, p.sla_deadline, p.created_at
         FROM public.permissions p
         LEFT JOIN public.users u ON u.id = p.requester_user_id
        WHERE p.current_stage = 'vice_principal'
          AND p.status IN ('PENDING','ESCALATED')
        ORDER BY CASE WHEN p.status = 'ESCALATED' THEN 0 ELSE 1 END,
                 p.sla_deadline ASC NULLS LAST,
                 p.created_at ASC
        LIMIT 10`,
    ).catch(() => ({ rows: [] as never[] })),
    query<{ access_state: string | null }>(
      `SELECT access_state FROM public.exam_day_state WHERE day = CURRENT_DATE LIMIT 1`,
    ).catch(() => ({ rows: [] as never[] })),
    query<{ n: string }>(
      `SELECT COUNT(*)::text AS n
         FROM public.users u
        WHERE u.role = 'student'
          AND EXISTS (
              SELECT 1 FROM public.student_details sd
               WHERE sd.user_id = u.id AND sd.residence_type = 'hostel'
          )`,
    ).catch(() => ({ rows: [{ n: "0" }] as never[] })),
  ]);

  return ok("vp.dashboard", {
    role: "vice_principal",
    delegatedForPrincipal: ctx.vp_delegated_active,
    counts: {
      pendingApprovals: ctx.pending_approvals,
      escalated: ctx.pending_escalated,
      overdue: ctx.overdue_approvals,
      openEscalationFlags: ctx.open_escalation_flags,
      slaBreaches: ctx.sla_breaches_open,
    },
    priorityItems: priority.rows.map((r) => ({
      ticket: r.ticket_number,
      status: r.status,
      workflowType: r.workflow_type,
      subject: r.student_name ? `${r.student_name} · ${r.reason ?? r.workflow_type}` : r.workflow_type,
      slaDeadline: r.sla_deadline,
      ageHours: Math.round((Date.now() - new Date(r.created_at).getTime()) / 3_600_000),
      decideVia: "/api/permissions/bulk",
    })),
    examDay: { accessState: examDay.rows[0]?.access_state ?? "UNKNOWN" },
    hostellers: Number(hostellerRes.rows[0]?.n ?? 0),
    activeLockdowns: ctx.active_lockdowns,
    upcomingDeadlines: ctx.upcoming_deadlines,
  });
}

// ── 3. Academic coordination (departments + exceptions) ────────────────

export async function getVpAcademics(auth: AuthContext): Promise<RO<unknown>> {
  const g = await vpCtx(auth);
  if (!g.ok) return g.out;

  const [deptStats, exceptions, deadlines] = await Promise.all([
    query<{
      code: string;
      name: string;
      faculty: string;
      students: string;
      present: string;
      total_people: string;
    }>(
      `WITH dept_users AS (
         SELECT COALESCE(d.code, u.department_id) AS code,
                COALESCE(d.name, u.department_id) AS name,
                u.id, u.role, u.name AS user_name
           FROM public.users u
           LEFT JOIN public.departments d ON d.code = u.department_id
          WHERE u.role IN ('faculty','hod','student') AND u.status = 'ACTIVE'
        )
        SELECT du.code,
               du.name,
               COUNT(*) FILTER (WHERE du.role IN ('faculty','hod'))::int AS faculty,
               COUNT(*) FILTER (WHERE du.role = 'student')::int AS students,
               0::int AS present,
               COUNT(*)::int AS total_people
           FROM dept_users du
          GROUP BY du.code, du.name
          ORDER BY total_people DESC
          LIMIT 12`,
    ).catch(() => ({ rows: [] as never[] })),
    query<{ roll: string; name: string; status: string; reason: string | null }>(
      `SELECT u.unique_id AS roll, u.name, sd.academic_status AS status, sd.status_reason AS reason
         FROM public.student_details sd
         JOIN public.users u ON u.id = sd.user_id
        WHERE sd.academic_status IN ('DEBARRED','SUSPENDED','DETAINED')
          OR sd.status_pending_approver IS NOT NULL
        ORDER BY sd.status_set_at DESC
        LIMIT 15`,
    ).catch(() => ({ rows: [] as never[] })),
    query<{ name: string; deadline_at: string | null; deadline_type: string | null }>(
      `SELECT name, deadline_at::text AS deadline_at, deadline_type
         FROM public.institutional_deadlines
        WHERE (deadline_at IS NULL OR deadline_at >= NOW())
        ORDER BY deadline_at ASC NULLS LAST
        LIMIT 10`,
    ).catch(() => ({ rows: [] as never[] })),
  ]);

  return ok("vp.academics", {
    departments: deptStats.rows,
    standingExceptions: exceptions.rows,
    upcomingAcademicDeadlines: deadlines.rows,
    twoPersonQueue: "/api/academic-status/pending (VP is an approver; maker != checker)",
  });
}

// ── 4. Pending approvals at the VP stage ───────────────────────────────

export async function getVpPendingApprovals(
  auth: AuthContext,
  args: Record<string, unknown> = {},
): Promise<RO<unknown>> {
  const g = await vpCtx(auth);
  if (!g.ok) return g.out;

  const workflowType = typeof args.workflow_type === "string" ? args.workflow_type : undefined;
  const limit = Math.min(typeof args.limit === "number" ? args.limit : 20, 50);

  const where: string[] = [
    "p.current_stage = 'vice_principal'",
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
    sla_deadline: string | null;
    student_name: string | null;
    created_at: string;
  }>(
    `SELECT p.ticket_number, p.workflow_type, p.reason, p.status, p.sla_deadline,
            u.name AS student_name, p.created_at
       FROM public.permissions p
       LEFT JOIN public.users u ON u.id = p.requester_user_id
      WHERE ${where.join(" AND ")}
      ORDER BY CASE WHEN p.status = 'ESCALATED' THEN 0 ELSE 1 END,
               p.sla_deadline ASC NULLS LAST,
               p.created_at ASC
      LIMIT $${params.length}`,
    params,
  ).catch(() => ({ rows: [] as never[] }));

  return ok("vp.pending_approvals", {
    count: rows.length,
    items: rows.map((r) => ({
      ticket: r.ticket_number,
      workflowType: r.workflow_type,
      subject: r.student_name ? `${r.student_name} · ${r.reason ?? r.workflow_type}` : r.workflow_type,
      status: r.status,
      slaDeadline: r.sla_deadline,
      ageHours: Math.round((Date.now() - new Date(r.created_at).getTime()) / 3_600_000),
      decideVia: "/api/permissions/bulk",
      escalateVia: "/api/hod/bridge/escalate-oie (exam chain) or /api/vp/bridge (to Principal)",
    })),
  });
}

// ── 5. Escalation bridge (VP side: raise + follow) ─────────────────────

export async function getVpBridge(auth: AuthContext): Promise<RO<unknown>> {
  const g = await vpCtx(auth);
  if (!g.ok) return g.out;

  const { rows } = await query<{
    id: string;
    from_role: string;
    ticket_id: string | null;
    note: string;
    status: string;
    created_by_name: string | null;
    created_at: string;
    responded_by: string | null;
    responded_at: string | null;
  }>(
    `SELECT f.* FROM public.vp_flags f ORDER BY f.created_at DESC LIMIT 50`,
  ).catch(() => ({ rows: [] as never[] }));

  const vpToPrincipal = rows.filter((r) => r.from_role === "vice_principal");
  const principalToVp = rows.filter((r) => r.from_role === "principal");

  return ok("vp.bridge", {
    unresolved: vpToPrincipal.filter((r) => r.status === "OPEN").length,
    vpToPrincipal: vpToPrincipal.map((r) => ({
      flagRef: r.id,
      ticket: r.ticket_id ?? undefined,
      note: r.note,
      status: r.status,
      raisedBy: r.created_by_name,
      raisedAt: r.created_at,
      respondedAt: r.responded_at,
      respondEndpoint: "/api/principal/inbound/[flagId]/respond (Principal side)",
    })),
    principalToVp: principalToVp.slice(0, 10).map((r) => ({
      flagRef: r.id,
      note: r.note,
      status: r.status,
      raisedAt: r.created_at,
    })),
    raiseNew: "POST /api/vp/bridge { note, ticketId? } — or the agent's prepare_vp_escalation draft",
  });
}

// ── 6. Examination access (read the queue the VP coordinates) ──────────

export async function getVpExamAccess(auth: AuthContext, args: Record<string, unknown> = {}): Promise<RO<unknown>> {
  const g = await vpCtx(auth);
  if (!g.ok) return g.out;

  const pendingOnly = args.pending_only !== false;
  const [exceptions, accessState] = await Promise.all([
    query<{
      ticket_number: string;
      status: string;
      current_stage: string;
      candidate_name: string | null;
      roll: string | null;
      updated_at: string;
    }>(
      `SELECT pr.ticket_number, pr.status, pr.current_stage,
              u.name AS candidate_name, sd.roll, pr.updated_at
         FROM public.permission_requests pr
         JOIN public.users u ON u.id = pr.student_user_id
         LEFT JOIN public.student_details sd ON sd.user_id = u.id
        WHERE pr.workflow_type = 'exam'
          AND (pr.status = 'REJECTED' OR pr.status = 'ESCALATED' OR pr.status = 'PENDING')
          AND pr.current_stage IN ('oie','exam_branch','hod')
          ${pendingOnly ? "AND pr.status = 'PENDING'" : ""}
        ORDER BY CASE WHEN pr.sla_deadline IS NOT NULL AND pr.sla_deadline < NOW() THEN 0 ELSE 1 END,
                 pr.updated_at DESC
        LIMIT 20`,
    ).catch(() => ({ rows: [] as never[] })),
    query<{ access_state: string | null }>(
      `SELECT access_state FROM public.exam_day_state WHERE day = CURRENT_DATE LIMIT 1`,
    ).catch(() => ({ rows: [] as never[] })),
  ]);

  return ok("vp.exam_access", {
    examDayState: accessState.rows[0]?.access_state ?? null,
    exceptions: exceptions.rows.map((r) => ({
      ticket: r.ticket_number,
      candidate: r.roll ? `${r.roll} · ${r.candidate_name ?? ""}` : r.candidate_name,
      status: r.status,
      stage: r.current_stage,
      updatedAt: r.updated_at,
      decideEndpoint: "/api/exam/access-exceptions",
    })),
  });
}

// ── 7. Class-level issues (VP coordination queue) ──────────────────────

export async function getVpClassIssues(auth: AuthContext): Promise<RO<unknown>> {
  const g = await vpCtx(auth);
  if (!g.ok) return g.out;

  const { rows } = await query<{
    id: string;
    topic: string;
    status: string;
    class_id: string | null;
    class_name: string | null;
    created_at: string;
  }>(
    `SELECT i.id, i.topic, i.status, i.class_id, c.name AS class_name, i.created_at
       FROM public.class_level_issues i
       LEFT JOIN public.classes c ON (c.id::text = i.class_id
                    OR c.department_id = i.class_id)
      WHERE i.status IN ('open','in_progress')
      ORDER BY i.created_at DESC
      LIMIT 20`,
  ).catch(() => ({ rows: [] as never[] }));

  return ok("vp.class_issues", {
    open: rows.length,
    items: rows.map((r) => ({
      ref: r.id,
      topic: r.topic,
      status: r.status,
      class: r.class_name ?? r.class_id ?? "unknown class",
      createdAt: r.created_at,
      resolveEndpoint: `/api/class-level-issues/${encodeURIComponent(r.id)}/resolve`,
    })),
  });
}

// ── 8. Hostel summary (aggregate, no PII per vp.hostel.aggregate.view) ─

export async function getVpHostelSummary(auth: AuthContext): Promise<RO<unknown>> {
  const g = await vpCtx(auth);
  if (!g.ok) return g.out;

  const { rows } = await query<{
    hostellers: string;
    present_in: string;
    occupancy: string;
    active_alerts: string;
    critical_7d: string;
    open_leave_requests: string;
  }>(
    `SELECT
       (SELECT COUNT(*)::text FROM public.users u
          WHERE u.role = 'student'
            AND EXISTS (SELECT 1 FROM public.student_details sd WHERE sd.user_id = u.id))::text AS hostellers,
       '0'::text AS present_in,
       (SELECT COALESCE(SUM(capacity)::text, '0') FROM public.campus_occupancy) AS occupancy,
       (SELECT COUNT(*)::text FROM public.alerts WHERE resolved = FALSE AND timestamp::date = CURRENT_DATE)::text AS active_alerts,
       (SELECT COUNT(*)::text FROM public.alerts WHERE resolved = FALSE AND severity = 'critical' AND timestamp >= NOW() - INTERVAL '7 days')::text AS critical_7d,
       (SELECT COUNT(*)::text FROM public.leave_requests lr
          WHERE lr.status = 'PENDING')::text AS open_leave_requests`,
  ).catch(() => ({
    rows: [
      {
        hostellers: "0",
        present_in: "0",
        occupancy: "0",
        active_alerts: "0",
        critical_7d: "0",
        open_leave_requests: "0",
      },
    ] as never[],
  }));

  const r = rows[0];
  return ok("vp.hostel_summary", {
    // Aggregate only — matches the vp.hostel.aggregate.view capability
    // ("no PII"): counts, never named occupants.
    hostellers: Number(r?.hostellers ?? 0),
    occupancy: Number(r?.occupancy ?? 0),
    activeAlertsToday: Number(r?.active_alerts ?? 0),
    criticalAlerts7d: Number(r?.critical_7d ?? 0),
    openLeaveRequests: Number(r?.open_leave_requests ?? 0),
  });
}

// ── 9. Retention / academic history (read the historical view) ─────────

export async function getVpHistory(auth: AuthContext, args: Record<string, unknown> = {}): Promise<RO<unknown>> {
  const g = await vpCtx(auth);
  if (!g.ok) return g.out;

  const scope = typeof args.scope === "string" ? args.scope : "institution";
  const decisions = await query<{
    workflow_type: string;
    approved: string;
    rejected: string;
  }>(
    `SELECT p.workflow_type,
            COUNT(*) FILTER (WHERE p.status = 'APPROVED')::int AS approved,
            COUNT(*) FILTER (WHERE p.status = 'REJECTED')::int AS rejected
       FROM public.permissions p
      WHERE p.status IN ('APPROVED','REJECTED')
        AND p.updated_at >= NOW() - INTERVAL '30 days'
      GROUP BY p.workflow_type
      ORDER BY COUNT(*) DESC
      LIMIT 10`,
  ).catch(() => ({ rows: [] as never[] }));

  return ok("vp.history", {
    scope,
    windowDays: 30,
    decisionTrend: decisions.rows,
    note: "Historical record-keeping only; no live state is inferred from it.",
  });
}
