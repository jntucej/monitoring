// src/lib/agent/tools/hod/monitor-tools.ts
// HOD Role Intelligence — department-scoped READ-ONLY monitoring tools.
//
// These tools surface the HOD's pending responsibilities and operational
// status: the approvals inbox, escalations, academic-status two-person rule
// tracking, attendance-correction reconciliation, internal-exam reviews, the
// OIE bridge, and flexible-class requests.
//
// Every tool is READ-ONLY and department-scoped using the same authoritative
// multi-department pattern as read-tools.ts:
//   - Scope = the HOD's full chaired-department set (home + user_departments),
//     applied with `department_id = ANY($1::text[])`.
//   - Admin/sysadmin are institution-wide.
//   - An HOD with no resolvable department fails closed (no cross-department
//     leak).
//   - The LLM never supplies the department scope.
//
// These are monitoring/retrieval tools only. Decisions (approve/reject/resolve)
// are executed through the existing domain APIs behind explicit confirmation in
// the execute layer — never from here.

import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { resolveHodContext, scopedDepartmentCodes, type HodContext } from "@/lib/hod/context-resolver";

interface Source { module: string; retrievedAt: string }
type RO<T> =
  | { ok: true; data: T; source: Source }
  | { ok: false; reason: string; message: string; source: Source };

function source(module: string): Source { return { module, retrievedAt: new Date().toISOString() }; }
function ok<T>(m: string, d: T): RO<T> { return { ok: true, data: d, source: source(m) }; }
function fail(m: string, r: string, msg: string): RO<never> {
  return { ok: false, reason: r, message: msg, source: source(m) };
}

async function safeCtx(auth: AuthContext): Promise<
  | { ok: true; ctx: HodContext }
  | { ok: false; out: RO<never> }
> {
  try {
    return { ok: true, ctx: await resolveHodContext(auth) };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "ERR";
    return {
      ok: false,
      out: fail("hod.context", msg === "HOD_NOT_FOUND" ? "NOT_HOD_CONTEXT" : "CONTEXT_RESOLUTION_FAILURE",
        "HOD context could not be resolved for your account."),
    };
  }
}

/** Department-code filter for permissions (requester's department) and similar
 *  user-scoped tables. Returns null codes for institution-wide callers. */
function deptCodes(ctx: HodContext, module: string): { codes: string[] | null } | { out: RO<never> } {
  if (ctx.role === "admin" || ctx.role === "sysadmin") return { codes: null };
  const codes = scopedDepartmentCodes(ctx);
  if (!codes || codes.length === 0) {
    return { out: fail(module, "DEPARTMENT_SCOPE_REQUIRED", "Your HOD account has no department scope; departmental records cannot be retrieved.") };
  }
  return { codes };
}

// ── 1. Approvals inbox (pending + escalated permission tickets) ───────────

export async function getHodApprovals(auth: AuthContext, args: Record<string, unknown> = {}): Promise<RO<unknown>> {
  const g = await safeCtx(auth);
  if (!g.ok) return g.out;
  const df = deptCodes(g.ctx, "hod.approvals");
  if ("out" in df) return df.out;

  const statusFilter = typeof args.status === "string" ? args.status.toUpperCase() : null;
  const params: unknown[] = df.codes ? [df.codes] : [];
  const deptClause = df.codes ? `AND u.department_id = ANY($1::text[])` : "";
  let statusClause = "";
  if (statusFilter === "PENDING" || statusFilter === "ESCALATED") {
    params.push(statusFilter);
    statusClause = `AND p.status = $${params.length}`;
  } else {
    statusClause = `AND p.status IN ('PENDING','ESCALATED')`;
  }

  const { rows } = await query<{
    id: string; ticket_number: string; workflow_type: string; reason: string | null;
    status: string; current_stage: string; sla_deadline: string | null; created_at: string;
    requester_name: string | null; requester_department: string | null;
  }>(
    `SELECT p.id::text, p.ticket_number, p.workflow_type, p.reason, p.status, p.current_stage,
            p.sla_deadline::text AS sla_deadline, p.created_at::text AS created_at,
            u.name AS requester_name, u.department_id AS requester_department
       FROM public.permissions p
       JOIN public.users u ON u.id = p.requester_user_id
      WHERE p.current_stage = 'hod' ${deptClause} ${statusClause}
      ORDER BY p.sla_deadline ASC NULLS LAST, p.created_at ASC
      LIMIT 100`,
    params,
  ).catch(() => ({ rows: [] as never[] }));

  const now = Date.now();
  return ok("hod.approvals", {
    approvals: rows.map((r) => ({
      ticket: r.ticket_number,
      workflowType: r.workflow_type,
      reason: r.reason,
      status: r.status,
      stage: r.current_stage,
      slaDeadline: r.sla_deadline,
      overdue: r.sla_deadline ? new Date(r.sla_deadline).getTime() < now : false,
      requester: r.requester_name,
      department: r.requester_department,
      createdAt: r.created_at,
    })),
    count: rows.length,
    pending: rows.filter((r) => r.status === "PENDING").length,
    escalated: rows.filter((r) => r.status === "ESCALATED").length,
    note: "Decisions are made through the approvals page or the confirmed execute layer; this tool only reads.",
  });
}

// ── 2. Academic-status two-person rule tracking ───────────────────────────

export async function getHodAcademicStatus(auth: AuthContext): Promise<RO<unknown>> {
  const g = await safeCtx(auth);
  if (!g.ok) return g.out;
  const df = deptCodes(g.ctx, "hod.academic_status");
  if ("out" in df) return df.out;

  // Students the HOD flagged (SUSPENDED/DEBARRED) that are awaiting a second
  // person's approval. The HOD CANNOT approve their own proposal — the pending
  // queue here is read-only tracking of what needs dean/principal/VP sign-off.
  const params: unknown[] = df.codes ? [df.codes] : [];
  const deptClause = df.codes ? `AND sd.department = ANY($1::text[])` : "";

  const { rows } = await query<{
    user_id: string; roll: string | null; name: string | null; department: string | null;
    academic_status: string | null; status_pending_approver: string | null;
    status_reason: string | null; status_set_at: string | null;
  }>(
    `SELECT sd.user_id::text, u.unique_id AS roll, u.name, sd.department,
            sd.academic_status, sd.status_pending_approver, sd.status_reason,
            sd.status_set_at::text AS status_set_at
       FROM public.student_details sd
       JOIN public.users u ON u.id = sd.user_id
      WHERE u.role = 'student' ${deptClause}
        AND (sd.status_pending_approver IS NOT NULL OR sd.academic_status IN ('SUSPENDED','DEBARRED'))
      ORDER BY sd.status_set_at ASC NULLS LAST
      LIMIT 100`,
    params,
  ).catch(() => ({ rows: [] as never[] }));

  return ok("hod.academic_status", {
    flaggedStudents: rows.map((r) => ({
      rollNo: r.roll,
      name: r.name,
      department: r.department,
      academicStatus: r.academic_status,
      awaitingApproval: r.status_pending_approver != null,
      pendingStatus: r.status_pending_approver,
      reason: r.status_reason,
      setAt: r.status_set_at,
    })),
    count: rows.length,
    awaitingSecondApproval: rows.filter((r) => r.status_pending_approver != null).length,
    twoPersonRule: "SUSPENDED/DEBARRED set by a HOD require Dean/Principal/VP confirmation before the flag is active. A HOD cannot approve their own proposal.",
  });
}

// ── 3. Attendance corrections / reconciliation ────────────────────────────

export async function getHodAttendanceCorrections(auth: AuthContext): Promise<RO<unknown>> {
  const g = await safeCtx(auth);
  if (!g.ok) return g.out;
  const df = deptCodes(g.ctx, "hod.attendance_corrections");
  if ("out" in df) return df.out;

  const params: unknown[] = df.codes ? [df.codes] : [];
  const deptClause = df.codes ? `AND u.department_id = ANY($1::text[])` : "";

  const { rows } = await query<{
    id: string; date: string; reason: string; status: string; created_at: string;
    person_name: string | null; department: string | null;
  }>(
    `SELECT ad.id::text, to_char(ad.date, 'YYYY-MM-DD') AS date, ad.reason, ad.status,
            ad.created_at::text AS created_at, u.name AS person_name, u.department_id AS department
       FROM public.attendance_disputes ad
       JOIN public.users u ON u.id = ad.person_id
      WHERE ad.status NOT IN ('RESOLVED','DISMISSED') ${deptClause}
      ORDER BY ad.created_at DESC
      LIMIT 100`,
    params,
  ).catch(() => ({ rows: [] as never[] }));

  return ok("hod.attendance_corrections", {
    corrections: rows.map((r) => ({
      date: r.date, reason: r.reason, status: r.status,
      student: r.person_name, department: r.department, createdAt: r.created_at,
    })),
    count: rows.length,
    note: "Resolution is executed through /api/hod/attendance/corrections/[id]/resolve behind confirmation.",
  });
}

// ── 4. Internal exam reviews (dept-scoped) ────────────────────────────────

export async function getHodExamReviews(auth: AuthContext): Promise<RO<unknown>> {
  const g = await safeCtx(auth);
  if (!g.ok) return g.out;
  const df = deptCodes(g.ctx, "hod.exam_reviews");
  if ("out" in df) return df.out;

  const params: unknown[] = df.codes ? [df.codes] : [];
  const deptClause = df.codes ? `AND c.department = ANY($1::text[])` : "";

  const { rows } = await query<{
    id: string; class_id: string | null; subject_code: string | null;
    proposed_date: string; status: string; notes: string | null; class_name: string | null;
  }>(
    `SELECT p.id::text, p.class_id::text, p.subject_code, p.proposed_date::text AS proposed_date,
            p.status, p.notes, c.name AS class_name
       FROM public.internal_exam_proposals p
       LEFT JOIN public.classes c ON c.id = p.class_id
      WHERE p.status IN ('PROPOSED','APPROVED','SCHEDULED') ${deptClause}
      ORDER BY p.proposed_date ASC
      LIMIT 100`,
    params,
  ).catch(() => ({ rows: [] as never[] }));

  return ok("hod.exam_reviews", {
    proposals: rows.map((r) => ({
      subject: r.subject_code, class: r.class_name, proposedDate: r.proposed_date,
      status: r.status, notes: r.notes,
    })),
    count: rows.length,
    pending: rows.filter((r) => r.status === "PROPOSED").length,
    note: "Approval requires the hod.exam.approve capability and is executed behind confirmation.",
  });
}

// ── 5. Flexible-class requests (pending HOD decisions) ────────────────────

export async function getHodFlexibleClasses(auth: AuthContext): Promise<RO<unknown>> {
  const g = await safeCtx(auth);
  if (!g.ok) return g.out;
  const df = deptCodes(g.ctx, "hod.flexible_classes");
  if ("out" in df) return df.out;

  const params: unknown[] = df.codes ? [df.codes] : [];
  const deptClause = df.codes ? `AND c.department_id::text = ANY($1::text[])` : "";

  const { rows } = await query<{
    id: string; type: string; session_date: string; period_no: number;
    approval_state: string; class_name: string | null; department: string | null;
  }>(
    `SELECT cf.id::text, cf.type, to_char(cf.session_date, 'YYYY-MM-DD') AS session_date,
            cf.period_no, cf.approval_state, c.name AS class_name, c.department_id::text AS department
       FROM public.class_flexible cf
       JOIN public.classes c ON c.id = cf.class_id
      WHERE cf.approval_state = 'pending' ${deptClause}
      ORDER BY cf.session_date ASC, cf.period_no ASC
      LIMIT 100`,
    params,
  ).catch(() => ({ rows: [] as never[] }));

  return ok("hod.flexible_classes", {
    requests: rows.map((r) => ({
      type: r.type, sessionDate: r.session_date, period: r.period_no,
      approvalState: r.approval_state, class: r.class_name, department: r.department,
    })),
    count: rows.length,
    note: "Extra classes are auto-approved; reschedule/substitute need HOD sign-off via the confirmed execute layer.",
  });
}

// ── 6. OIE bridge threads (class doubt escalations) ───────────────────────

export async function getHodOieBridge(auth: AuthContext): Promise<RO<unknown>> {
  const g = await safeCtx(auth);
  if (!g.ok) return g.out;
  const df = deptCodes(g.ctx, "hod.oie_bridge");
  if ("out" in df) return df.out;

  // class_doubt_escalations links to a chat group (group_id); the group carries
  // department_id (migration 20281224000008). Scope through that join. Rows
  // whose group has no department are excluded for a scoped HOD (fail closed)
  // but included for institution-wide callers.
  const params: unknown[] = df.codes ? [df.codes] : [];
  const deptClause = df.codes ? `AND cg.department_id = ANY($1::text[])` : "";

  const { rows } = await query<{
    id: string; topic: string; status: string; target_role: string | null;
    updated_at: string | null; asked_by_name: string | null; department: string | null;
  }>(
    `SELECT e.id::text, e.topic, e.status, e.target_role, e.updated_at::text AS updated_at,
            u.name AS asked_by_name, cg.department_id AS department
       FROM public.class_doubt_escalations e
       JOIN public.chat_groups cg ON cg.id = e.group_id
       LEFT JOIN public.users u ON u.id = e.asked_by
      WHERE e.status IN ('submitted','routed') ${deptClause}
      ORDER BY e.updated_at DESC NULLS LAST
      LIMIT 50`,
    params,
  ).catch(() => ({ rows: [] as never[] }));

  return ok("hod.oie_bridge", {
    threads: rows.map((r) => ({
      topic: r.topic, status: r.status, targetRole: r.target_role,
      askedBy: r.asked_by_name, department: r.department, updatedAt: r.updated_at,
    })),
    count: rows.length,
    note: "Escalation to OIE and replies are executed through /api/hod/os/bridge/* behind confirmation.",
  });
}

// ── 7. Consolidated responsibility monitor ────────────────────────────────

export async function getHodPendingResponsibilities(auth: AuthContext): Promise<RO<unknown>> {
  const [approvals, academicStatus, corrections, exams, flexible] = await Promise.all([
    getHodApprovals(auth, {}),
    getHodAcademicStatus(auth),
    getHodAttendanceCorrections(auth),
    getHodExamReviews(auth),
    getHodFlexibleClasses(auth),
  ]);

  const count = (r: { ok: boolean; data?: unknown }) =>
    r.ok ? Number((r.data as { count?: number })?.count ?? 0) : 0;

  return ok("hod.responsibilities", {
    generatedAt: new Date().toISOString(),
    approvals: { count: count(approvals), pending: approvals.ok ? (approvals.data as { pending: number }).pending : 0, escalated: approvals.ok ? (approvals.data as { escalated: number }).escalated : 0 },
    academicStatusAwaitingApproval: academicStatus.ok ? (academicStatus.data as { awaitingSecondApproval: number }).awaitingSecondApproval : 0,
    attendanceCorrections: count(corrections),
    examProposalsPending: exams.ok ? (exams.data as { pending: number }).pending : 0,
    flexibleClassRequests: count(flexible),
    note: "Each item links to its authoritative source. Items awaiting another authority are shown for tracking, not as HOD action items.",
  });
}