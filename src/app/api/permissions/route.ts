import { errMsg, errCode } from "@/lib/err-msg";
import { NextRequest, NextResponse } from "next/server";

import { withMutationGuard } from "@/server/http/mutation-guard";
import { withAuthorization } from "@/middleware/authorization";
import { assertCsrf } from "@/lib/csrf";
import { fail } from "@/server/http/response";
import { addAudit, addNotification, getLinkedPersons, getStudentGuardianLink } from "@/lib/db";
import { query, withTransaction } from "@/lib/postgres";
import {
  resolveInitialStageForRequester,
  generateTicketNumber,
  computeSlaDeadline,
  type WorkflowType,
} from "@/lib/permission-workflow";
import { RATE_LIMITS } from "@/config/app-constants";
import { resolveHostelScope } from "@/lib/hostel-scope";
import type { AuthContext } from "@/lib/authContext";


// Maps each role to the permission workflow stages it may act upon when
// assigned_to_me=true is requested. The principal/warden consolidation means
// that both "principal" and "warden_or_principal" stages are relevant.
const STAGES_BY_ROLE: Record<string, string[]> = {
  principal:       ["principal", "warden_or_principal"],
  vice_principal:  ["vice_principal", "principal", "warden_or_principal"],
  hod:             ["hod"],
  faculty:         ["hod"], // faculty escalates to HOD
  deputy_warden:   ["deputy_warden"],
  hostel_manager:  ["hostel_manager"],
  caretaker:       ["caretaker"],
  oie:             ["oie"],
  exam_branch:     ["exam_branch", "exam_branch_forwarded", "oie"],
  exam_superintendent: ["exam_superintendent"],
  supervisor:      ["warden_or_principal", "principal"], // escalation chain
};

interface CreatePermissionBody {
  workflowType?: WorkflowType;
  reason?: string;
  description?: string;
  fromDate?: string;
  toDate?: string;
  priority?: "low" | "medium" | "high" | "urgent";
  branch?: string;
  hostelScope?: "boys" | "girls";
  documentRequired?: boolean;
  studentUserId?: string;
}

const VALID_WORKFLOWS: WorkflowType[] = ["hostel", "exam", "memo", "staff_leave", "lab_access"];
const VALID_PRIORITIES: Array<CreatePermissionBody["priority"]> = [
  "low", "medium", "high", "urgent",
];

async function deriveHostelScope(
  workflowType: WorkflowType,
  studentUserId: string,
): Promise<"boys" | "girls" | null> {
  if (workflowType !== "hostel") return null;
  const { rows } = await query<{
    gender: string | null;
    building_gender: string | null;
  }>(
    `SELECT sd.gender,
            hb.gender AS building_gender
       FROM public.student_details sd
       LEFT JOIN public.hostel_buildings hb
              ON UPPER(hb.code) = UPPER(sd.hostel_block)
      WHERE sd.user_id = $1
      LIMIT 1`,
    [studentUserId],
  );
  const g = (rows[0]?.gender ?? "").trim().toLowerCase();
  if (g === "male") return "boys";
  if (g === "female") return "girls";
  const bg = (rows[0]?.building_gender ?? "").trim().toLowerCase();
  if (bg === "male") return "boys";
  if (bg === "female") return "girls";
  return null;
}

// Canonical exit-reason mapping for pass-type driven requests (the hosteller
// gate ticket + PassCreateFormV2 send passType rather than a reason code).
const PASS_TYPE_REASON_MAP: Record<string, string> = {
  day_out: "day_pass",
  local_outing: "day_pass",
  outpass_home: "home_out",
  overnight_out: "home_out",
  medical_leave: "special_leave",
  emergency_leave: "emergency",
};

// SLA windows are data-driven: `computeSlaDeadline` now resolves them from the
// `config_permission_sla` table (migration 20271231000004) with a code fallback,
// so an operator can change a deadline without a code change. The old inline
// SLA_HOURS map + computeSlaDeadline were removed.

async function handlePost(
  req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  const csrf = assertCsrf(req);
  if (csrf) return csrf;
  const raw = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  // UI forms mix casing: PermissionRequestForm posts camelCase
  // (workflowType/fromDatetime), the student leave-requests + guardian
  // pass-leave forms post snake_case (workflow_type/from). Accept both.
  const body = {
    ...raw,
    workflowType: (raw.workflowType ?? raw.workflow_type ?? undefined) as WorkflowType,
    studentUserId: (raw.studentUserId ?? raw.student_user_id ?? undefined) as string,
    hostelScope: (raw.hostelScope ?? raw.hostel_scope ?? undefined) as "boys" | "girls" | undefined,
    documentRequired: raw.documentRequired ?? raw.document_required,
    fromDate: (raw.fromDate ?? raw.fromDateTime ?? raw.fromDatetime ?? raw.from ?? undefined) as string | undefined,
    toDate: (raw.toDate ?? raw.toDateTime ?? raw.toDatetime ?? raw.to ?? undefined) as string | undefined,
    reason: (raw.reason ?? raw.description ?? undefined) as string | undefined,
  } as CreatePermissionBody;
  const passType = String(raw.passType ?? raw.pass_type ?? "").trim().toLowerCase();
  const mappedReason = passType ? PASS_TYPE_REASON_MAP[passType] : undefined;

  const workflowType = body.workflowType;
  if (!workflowType || !VALID_WORKFLOWS.includes(workflowType)) {
    return fail(
      "INVALID_WORKFLOW",
      `workflowType must be one of: ${VALID_WORKFLOWS.join(", ")}`,
      400,
    );
  }
  // Historical role gate: any requester role may open a ticket.
  if (!["student", "parent", "guardian", "admin", "sysadmin", "staff", "faculty", "oie", "exam_branch"].includes(auth.role)) {
    return fail("FORBIDDEN", "Role may not submit permission requests", 403);
  }
  const rawReason = (body.reason ?? "").trim();
  const reason = workflowType === "hostel" && mappedReason ? mappedReason : rawReason;
  const priority = VALID_PRIORITIES.includes((body.priority ?? "medium") as "low" | "medium" | "high" | "urgent")
    ? (body.priority ?? "medium")
    : "medium";

  let studentUserId: string;
  if (["parent", "guardian"].includes(auth.role)) {
    if (!body.studentUserId) {
      return fail("MISSING_PARAM", "student_user_id is required", 400);
    }
    const children = await getLinkedPersons(auth.userId).catch(() => [] as unknown[]);
    const isChild = (children as Array<Record<string, unknown>>).some(
      (c) => c.child_id === body.studentUserId || c.id === body.studentUserId || c.uniqueId === body.studentUserId,
    );
    if (!isChild) return fail("NOT_YOUR_CHILD", "Not your child", 403);
    studentUserId = body.studentUserId;
  } else if (body.studentUserId && body.studentUserId !== auth.userId) {
    if (!["admin", "sysadmin", "principal", "vice_principal", "hod"].includes(auth.role)) {
      return fail("FORBIDDEN", "Only staff may submit on behalf of a student", 403);
    }
    studentUserId = body.studentUserId;
  } else {
    studentUserId = body.studentUserId ?? auth.userId;
  }

  const { rows: studentRows } = await query<{ id: string; role: string }>(
    `SELECT id, role FROM users WHERE id = $1 AND status = 'ACTIVE' LIMIT 1`,
    [studentUserId],
  );
  if (!studentRows[0]) {
    return fail("STUDENT_NOT_FOUND", "Target student not found or inactive", 404);
  }

  const initialStage = resolveInitialStageForRequester(workflowType, auth.role);
  const derivedScope = await deriveHostelScope(workflowType, studentUserId);
  // Scope is always derived from the target student's gender. Only privileged
  // staff may supply an explicit fallback when the student profile has no
  // gender — students/parents/guardians cannot spoof hostel_scope.
  const canSupplyExplicitScope = ["admin", "sysadmin", "principal", "vice_principal", "hod"].includes(auth.role);
  const explicitScope =
    workflowType === "hostel" &&
    canSupplyExplicitScope &&
    (body.hostelScope === "boys" || body.hostelScope === "girls")
      ? body.hostelScope
      : null;
  const hostelScope = derivedScope ?? explicitScope;

  const branch =
    workflowType === "staff_leave"
      ? (auth.departmentId ?? body.branch ?? null)
      : (body.branch ?? null);

  const fromDate = body.fromDate ? new Date(body.fromDate) : null;
  const toDate = body.toDate ? new Date(body.toDate) : null;
  if (fromDate && toDate && fromDate > toDate) {
    return fail("INVALID_DATES", "fromDate must be <= toDate", 400);
  }

  const ticketNumber = await generateTicketNumber(workflowType);
  const slaDeadline = await computeSlaDeadline(workflowType, initialStage);

  let inserted: { id: string } | null = null;
  let insErr: unknown = null;
  try {
    const result = await withTransaction(
      async (tx) => {
        const res = await tx.query(
          `INSERT INTO public.permissions (
             ticket_number, workflow_type, requester_user_id, student_user_id,
             current_stage, status, priority, stage_history, document_required,
             reason, description, from_date, to_date, hostel_scope, branch,
             routed_to_role, sla_deadline
           ) VALUES (
             $1, $2, $3, $4, $5, 'PENDING', $6,
             '{}', $7, $8, $9, $10, $11, $12, $13, $5, $14
           )
           RETURNING id, ticket_number, workflow_type, current_stage, status`,
          [
            ticketNumber,         // $1 ticket_number
            workflowType,         // $2 workflow_type
            auth.userId,          // $3 requester_user_id
            studentUserId,        // $4 student_user_id
            initialStage,         // $5 current_stage (= routed_to_role)
            priority,             // $6 priority
            Boolean(body.documentRequired), // $7 document_required
            reason,               // $8 reason
            body.description ?? null,      // $9 description
            fromDate?.toISOString() ?? null, // $10 from_date
            toDate?.toISOString() ?? null,   // $11 to_date
            hostelScope,          // $12 hostel_scope
            branch,               // $13 branch
            slaDeadline,          // $14 sla_deadline
          ]
        );
        return res.rows[0];
      },
      { currentUserId: auth.userId, currentRole: auth.role }
    );
    inserted = result;
  } catch (e) {
    insErr = e;
    if (errCode(e) === "42501") {
      console.error("[permissions POST] RLS blocked insert", errMsg(e));
    } else {
      console.error("[permissions POST] DB error", errMsg(e));
    }
  }
  if (!inserted) {
    return fail("DB_ERROR", insErr ? "Insert failed: RLS or constraint violation" : "Insert failed", 500);
  }

  await addAudit({
    action: "PERMISSION_REQUEST_CREATED",
    userId: auth.userId,
    userName: auth.email ?? auth.userId,
    role: auth.role,
    details: JSON.stringify({
      ticket: ticketNumber,
      workflowType,
      initialStage,
      hostelScope,
      branch,
      studentUserId,
    }),
  });

  await notifyStage(initialStage, ticketNumber, workflowType, studentUserId);

  // Historical success shape: { success: true, data: {..., ticket_number} }.
  // UI forms read json.success && json.data?.ticket_number.
  return NextResponse.json({
    success: true,
    data: {
      id: inserted.id,
      ticket_number: ticketNumber,
      ticketNumber,
      workflowType,
      currentStage: initialStage,
      status: "PENDING",
      hostelScope,
      branch,
      slaDeadline,
    },
  });
}

async function handleGet(
  req: NextRequest,
  { auth }: { auth: AuthContext },
): Promise<Response> {
  const url = new URL(req.url);
  const status = url.searchParams.get("status") ?? undefined;
  // Callers use three param names for the workflow filter
  // (workflowType / workflow_type / workflow) — accept all of them.
  const workflow =
    (url.searchParams.get("workflowType") ??
      url.searchParams.get("workflow_type") ??
      url.searchParams.get("workflow")) as WorkflowType | null;
  const stage = url.searchParams.get("stage") ?? url.searchParams.get("assigned_stage") ?? undefined;
  const assignedToMe = url.searchParams.get("assigned_to_me");
  const asParam = url.searchParams.get("as");
  const limit = Math.min(Number(url.searchParams.get("limit") ?? 100), 500);
  const offset = Math.max(Number(url.searchParams.get("offset") ?? 0), 0);
  const ticket = url.searchParams.get("ticket") ?? undefined;

  const where: string[] = [];
  const params: unknown[] = [];

  const role: string = auth.role;

  // Scope to hostel-only or institutional-only (non-hostel) when ?as= is provided.
  if (asParam === "hostel") {
    where.push("workflow_type = 'hostel'");
  } else if (asParam === "institutional") {
    where.push("workflow_type <> 'hostel' AND workflow_type IS NOT NULL");
  }

  // assigned_to_me filter: restrict to stages that the caller's role can act on.
  if (assignedToMe === "true" || assignedToMe === "1") {
    const myStages = STAGES_BY_ROLE[role];
    if (myStages) {
      const placeholders = myStages.map((_, i) => `$${params.length + i + 1}`).join(", ");
      params.push(...myStages);
      where.push(`current_stage IN (${placeholders})`);
    }
  }

  // If a ?stage= filter is supplied, restrict it to stages the caller's role
  // may act on. Without this, hod (STAGES_BY_ROLE["hod"]=["hod"]) could
  // pass ?stage=principal and read the principal queue — a cross-role
  // information leak. Roles absent from STAGES_BY_ROLE get no stage filter.
  if (stage) {
    const myStages = STAGES_BY_ROLE[role];
    if (myStages && !myStages.includes(stage)) {
      return fail("FORBIDDEN", "Stage not permitted for this role", 403);
    }
  }

  if (["admin", "sysadmin"].includes(role)) {
    // see everything
  } else if (["principal", "vice_principal"].includes(role)) {
    // see everything
  } else if (["caretaker", "deputy_warden", "hostel_manager", "chief_warden"].includes(role)) {
    // Block + gender isolation: scoped roles see non-hostel workflows they
    // already had access to, plus only hostel tickets matching their gender
    // scope and (when assigned) their block. NULL hostel_scope rows are NOT
    // visible to scoped roles (closes the legacy leak).
    const scope = await resolveHostelScope(auth);
    if (!scope.allowed) {
      where.push(`workflow_type <> 'hostel'`);
    } else {
      const clauses = [`workflow_type <> 'hostel'`];
      const hostelClauses: string[] = [];
      if (scope.gender !== "both") {
        params.push(scope.gender);
        hostelClauses.push(`hostel_scope = $${params.length}`);
      } else {
        hostelClauses.push(`hostel_scope IS NOT NULL`);
      }
      if (scope.block) {
        params.push(scope.block);
        hostelClauses.push(`EXISTS (
          SELECT 1 FROM public.student_details sd_scope
           WHERE (sd_scope.user_id = p.student_user_id OR sd_scope.user_id = p.requester_user_id)
             AND UPPER(sd_scope.hostel_block) = UPPER($${params.length})
        )`);
      }
      clauses.push(`(${hostelClauses.join(" AND ")})`);
      where.push(`(${clauses.join(" OR ")})`);
    }
  } else if (["hod", "faculty", "oie", "exam_branch", "exam_superintendent"].includes(role)) {
    params.push(auth.departmentId ?? "");
    where.push(`(workflow_type NOT IN ('staff_leave','memo') OR branch = $${params.length} OR branch IS NULL)`);
    // HOD additionally: their workflow is scoped to the "hod" stage only —
    // they must not read the exam or principal queues even when a ?stage=
    // filter is omitted. admin/sysadmin/principal keep campus-wide visibility.
    if (role === "hod") {
      where.push(`current_stage IN ('hod','principal')`);
    }
  } else if (["parent", "guardian"].includes(role)) {
    params.push(auth.userId);
    where.push(`(
      requester_user_id IN (SELECT user_id FROM student_details WHERE guardian_id = $${params.length})
      OR requester_user_id = $${params.length}
    )`);
  } else if (role === "student") {
    params.push(auth.userId);
    where.push(`(requester_user_id = $${params.length} OR student_user_id = $${params.length})`);
  } else if (role === "staff") {
    params.push(auth.userId);
    where.push(`(requester_user_id = $${params.length})`);
  } else if (role === "supervisor") {
    // Supervisors action out-pass / staff-leave escalations across the whole
    // campus (their supervised gates are advisory, not a data filter), so
    // they see all requests — same as principal, whose escalation chain they
    // feed.
  } else if (role === "operator") {
    // Operators action hostel out-passes at the gate (their pass-verification
    // page). The operator stage in the workflow is "hostel_manager", so scope
    // them to that stage only — they must not see exam/memo/staff-leave queues.
    params.push("hostel_manager");
    where.push(`current_stage = $${params.length}`);
  } else if (["mess_incharge", "worker"].includes(role)) {
    // Operational roles: no approval queue of their own. Their consoles poll
    // /api/permissions for the shared "Quick Actions" widget — return an
    // explicit empty queue instead of 403ing or querying a nonexistent stage
    // value (the `current_stage` column has a check constraint and would
    // reject any made-up stage string with 22P02).
    return NextResponse.json({
      success: true,
      data: {
        permissions: [],
        summary: { pending: 0, granted: 0, denied: 0, expired: 0, total: 0 },
      },
    });
  } else {
    return fail("FORBIDDEN", "Role has no permission visibility", 403);
  }

  if (status) {
    params.push(status);
    where.push(`status = $${params.length}`);
  }
  if (workflow) {
    params.push(workflow);
    where.push(`workflow_type = $${params.length}`);
  }
  if (stage) {
    params.push(stage);
    where.push(`current_stage = $${params.length}`);
  }
  if (ticket) {
    params.push(ticket);
    where.push(`ticket_number = $${params.length}`);
  }

  params.push(limit, offset);
  // `student` / `requester` are scalar subquery embeds (raw SQL, not
  // PostgREST) — the UI cards read row.student?.name / .role and
  // row.requester?.name. student_details is nested for roll display.
  const sql = `
    SELECT p.id, p.ticket_number, p.workflow_type, p.requester_user_id,
           p.current_stage, p.status, p.priority,
           p.hostel_scope, p.branch, p.reason, p.description,
           p.from_date, p.to_date, p.direct_generated, p.routed_to_role,
           p.forwarded_from_role, p.sla_deadline, p.created_at,
           p.updated_at, p.stage_history,
           (
             SELECT jsonb_build_object(
               'id', u.id, 'name', COALESCE(sd.student_name, u.name),
               'role', u.role, 'unique_id', u.unique_id,
               'student_details', jsonb_build_object(
                 'roll', sd.roll, 'student_name', sd.student_name,
                 'year', sd.year, 'department', sd.department
               )
             )
             FROM users u
             LEFT JOIN student_details sd ON sd.user_id = u.id
             WHERE u.id = p.requester_user_id
           ) AS student,
           (
             SELECT jsonb_build_object(
               'id', u.id, 'name', u.name, 'email', u.email,
               'phone', u.phone, 'role', u.role, 'unique_id', u.unique_id
             )
             FROM users u WHERE u.id = p.requester_user_id
           ) AS requester
      FROM permissions p
     WHERE ${where.length ? where.map((w) => w.replace(/permissions\./g, "p.")).join(" AND ") : "TRUE"}
     ORDER BY
       CASE p.status WHEN 'PENDING' THEN 0 WHEN 'ESCALATED' THEN 1 ELSE 2 END,
       p.sla_deadline ASC NULLS LAST,
       p.created_at DESC
     LIMIT $${params.length - 1} OFFSET $${params.length}
  `;

  const { rows } = await query(sql, params, {
    currentUserId: auth.userId,
    currentRole: auth.role,
  });
  // Historical flat-array contract: every UI consumer reads
  //   { success: true, data: PermissionRow[], total }
  // (array directly under `data`, with `student`/`requester` embeds and a
  // top-level `success` flag). The batch-5 rewrite briefly returned
  // ok({ items, total, ... }) which silently broke ~84 consumers.
  return NextResponse.json({ success: true, data: rows, total: rows.length });
}

async function notifyStage(
  stage: string,
  ticket: string,
  workflowType: WorkflowType,
  studentUserId: string,
): Promise<void> {
  const { rows } = await query<{ id: string }>(
    `SELECT id FROM users WHERE role = $1 AND status = 'ACTIVE'`,
    [stage],
  );
  await Promise.all(
    rows.map((u) =>
      addNotification(
        "user",
        u.id,
        "permission",
        "New Permission Request",
        `Ticket ${ticket} needs your review (${workflowType})`,
      ),
    ),
  );

  // Notify student's linked guardian of new request
  if (studentUserId) {
    try {
      const guardianId = await getStudentGuardianLink(studentUserId);
      if (guardianId) {
        await addNotification(
          "user",
          guardianId,
          "permission",
          "Pass Request Submitted",
          `Your ward submitted a ${workflowType} pass request (Ticket ${ticket}).`,
        );
      }
    } catch (err) {
      console.error("[permissions] Error notifying guardian of submission:", err);
    }
  }
}

export const POST = withMutationGuard(handlePost, {
  rateLimit: RATE_LIMITS.PERMISSION_CREATE,
});
export const GET = withAuthorization(handleGet);
