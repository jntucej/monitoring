// /api/warden/leaves
// GET — the warden's pending + recent leave requests for their assigned hostel
//      (or all, for admin/sysadmin).
// POST — warden tap: approve (DRAFT→WARDEN_APPROVED) or reject
//      (DRAFT→REJECTED) a hostel-leave request for a student in their hostel.
//      The warden is the FIRST hop of the leave chain; without their tap the
//      chain stalls at DRAFT and the gate keeps PENDING_HOSTEL_LEAVE.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { withRateLimit } from "@/lib/rate-limit";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { logAuditEvent } from "@/lib/audit";
import {
  resolveHostelScope,
  resolveStudentHostelByUserId,
  scopeAllowsStudent,
  scopeToStudentGender,
} from "@/lib/hostel-scope";
import type { AuthContext } from "@/lib/authContext";
import { RATE_LIMITS } from "@/config/app-constants";

const READ_ROLES = ["admin", "sysadmin", "deputy_warden", "hostel_manager", "caretaker"];

interface LeaveRow {
  id: string;
  student_id: string;
  student_name: string;
  roll: string | null;
  hostel_block: string | null;
  from_ts: string;
  to_ts: string;
  status: string;
  reason: string;
  reason_type: string | null;
  created_at: string;
}

async function implGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  if (!READ_ROLES.includes(auth.role)) return fail("FORBIDDEN", "No leave-list visibility", 403);

  const status = req.nextUrl.searchParams.get("status"); // DRAFT | WARDEN_APPROVED | ...
  const today = new Date().toISOString().slice(0, 10);

  // Block + gender scoping via the shared resolver: admin/sysadmin see all
  // leaves; every other role sees only leaves for students in their block
  // and, when the scope is gender-specific, of the matching gender
  // (fail-closed on unknown gender). An unassigned scope is an empty list,
  // not a 403 — the caller legitimately has no hostel to manage.
  let block: string | null = null;
  let studentGender: "male" | "female" | null = null;
  if (!["admin", "sysadmin"].includes(auth.role)) {
    const scope = await resolveHostelScope(auth);
    if (!scope.allowed) {
      return ok({ items: [], total: 0, pending: 0 });
    }
    block = scope.block;
    studentGender = scopeToStudentGender(scope.gender);
  }

  const params: unknown[] = [];
  const where: string[] = [];
  const pushParam = (value: unknown): string => {
    params.push(value);
    return `$${params.length}`;
  };

  if (block) where.push(`lr.hostel_block = ${pushParam(block)}`);
  if (studentGender) {
    where.push(
      `EXISTS (SELECT 1 FROM public.student_details sd ` +
        `WHERE sd.user_id = lr.student_id AND sd.gender = ${pushParam(studentGender)})`,
    );
  }
  if (status) {
    where.push(`lr.status = ${pushParam(status)}`);
  } else {
    // Default: actionable + recently completed, exclude terminal noise.
    where.push(
      `lr.status = ANY(${pushParam(["DRAFT", "WARDEN_APPROVED", "PARENT_ACKNOWLEDGED", "GATE_ISSUED"])})`,
    );
  }
  const todayRef = pushParam(today);

  const { rows } = await query<LeaveRow>(
    `SELECT
       lr.id::text, lr.student_id::text AS student_id,
       u.name AS student_name, sd.roll,
       lr.hostel_block,
       to_char(lr.from_ts, 'YYYY-MM-DD HH24:MI') AS from_ts,
       to_char(lr.to_ts,   'YYYY-MM-DD HH24:MI') AS to_ts,
       lr.status, lr.reason, lr.reason_type,
       to_char(lr.created_at, 'YYYY-MM-DD HH24:MI') AS created_at
      FROM public.leave_requests lr
      JOIN public.users u ON u.id = lr.student_id
      LEFT JOIN public.student_details sd ON sd.user_id = u.id
      WHERE ${where.join(" AND ")}
        AND lr.from_ts::date <= (${todayRef}::date + interval '7 days')
      ORDER BY lr.from_ts ASC
      LIMIT 200`,
    params,
  );

  return ok({ items: rows, total: rows.length, pending: rows.filter((r) => r.status === "DRAFT").length });
}

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const body = (await req.json().catch(() => null)) as
    | { leaveRequestId?: string; action?: "approve" | "reject"; reason?: string }
    | null;
  if (!body?.leaveRequestId) return fail("VALIDATION_ERROR", "leaveRequestId required", 400);
  const action = body.action ?? "approve";

  // Only warden-class roles may act; admin/sysadmin too.
  if (!["admin", "sysadmin", "deputy_warden", "hostel_manager"].includes(auth.role)) {
    return fail("FORBIDDEN", "Only warden-class roles may approve/reject hostel leave", 403);
  }

  // Ownership: the request's student must be inside the caller's block +
  // gender scope (fail-closed on unknown student block/gender). admin/sysadmin
  // are unscoped.
  if (auth.role !== "admin" && auth.role !== "sysadmin") {
    const { rows: lrRows } = await query<{ student_id: string; status: string }>(
      `SELECT student_id, status FROM public.leave_requests WHERE id = $1::uuid LIMIT 1`,
      [body.leaveRequestId],
    );
    if (lrRows.length === 0) return fail("NOT_FOUND", "Leave request not found", 404);
    const scope = await resolveHostelScope(auth);
    const student = await resolveStudentHostelByUserId(lrRows[0].student_id);
    if (!scopeAllowsStudent(scope, student)) {
      return fail("FORBIDDEN_HOSTEL_SCOPE", "Leave request is outside your hostel block/gender scope", 403);
    }
    if (lrRows[0].status !== "DRAFT") {
      return fail("CONFLICT", `Leave request is ${lrRows[0].status}, not DRAFT`, 409);
    }
  }

  const newStatus = action === "approve" ? "WARDEN_APPROVED" : "REJECTED";
  const now = new Date().toISOString();

  await query(
    `UPDATE public.leave_requests
        SET status = $2,
            warden_approved_at = CASE WHEN $2 = 'WARDEN_APPROVED' THEN NOW() ELSE NULL END,
            warden_approved_by = CASE WHEN $2 = 'WARDEN_APPROVED' THEN $3::uuid ELSE NULL END,
            rejected_by = CASE WHEN $2 = 'REJECTED' THEN $3::uuid ELSE NULL END,
            reject_reason = CASE WHEN $2 = 'REJECTED' THEN $4 ELSE NULL END,
            rejected_at = CASE WHEN $2 = 'REJECTED' THEN NOW() ELSE NULL END
      WHERE id = $1::uuid`,
    [body.leaveRequestId, newStatus, auth.userId, action === "reject" ? body.reason ?? null : null],
  );

  await logAuditEvent({
    action: action === "approve" ? "LEAVE_WARDEN_APPROVED" : "LEAVE_WARDEN_REJECTED",
    userId: auth.userId,
    userName: "",
    userRole: auth.role,
    details: { leaveRequestId: body.leaveRequestId, action, reason: body.reason ?? null },
  });

  // Notify the student so they know their warden tap happened.
  try {
    const { rows: studentRows } = await query<{ student_id: string }>(
      `SELECT student_id FROM public.leave_requests WHERE id = $1::uuid`,
      [body.leaveRequestId],
    );
    if (studentRows[0]) {
      const { publishNotification } = await import("@/lib/notifications/bus");
      await publishNotification({
        eventType: "leave.warden.action",
        scope: `user:${studentRows[0].student_id}`,
        payload: { leaveRequestId: body.leaveRequestId, wardenAction: action },
        channels: ["in_app"],
        title: action === "approve" ? "Hostel leave — warden approved" : "Hostel leave — warden rejected",
        message:
          action === "approve"
            ? "Your hostel leave was approved by the warden. Wait for parent acknowledgement, then your gate pass becomes valid."
            : `Your hostel leave was rejected by the warden${body.reason ? `: ${body.reason}` : ""}.`,
        actorRole: auth.role,
        actorId: auth.userId,
      });
    }
  } catch {
    // notification is best-effort
  }

  return ok({ leaveRequestId: body.leaveRequestId, status: newStatus, at: now });
}

export const GET = withAuthorization(implGet, {
  requiredRole: ["admin", "sysadmin", "deputy_warden", "hostel_manager", "caretaker"],
});
export const POST = withMutationGuard(implPost, {
  requiredRole: ["admin", "sysadmin", "deputy_warden", "hostel_manager"],
  rateLimit: RATE_LIMITS.mutation,
});
