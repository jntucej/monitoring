// src/app/api/hod/registrations/approve/route.ts
// Stage-2 of the 3-stage course-registration approval pipeline.
//
// The HoD (scoped to their department) countersigns a student's PENDING_HOD
// registrations, advancing them to APPROVED (the academic section then archives
// + provisions downstream via the outbox). HoD may also RETURN the batch
// (status -> RETURNED) for correction, or handle an unoffered-subject
// alternate-choice by swapping the offering before approving.
//
// Scope guard: the approver's department (users.department_id) must match the
// student's, unless the actor is principal/admin/sysadmin (institution-wide).
// Commit is atomic via withOutboxTransaction + REGISTRATION_HOD_APPROVED outbox.

import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/kernel/outbox";

const TENANT = "00000000-0000-0000-0000-000000000000";
const UNRESTRICTED = new Set(["principal", "admin", "sysadmin"]);

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const body = (await req.json().catch(() => ({}))) as {
    studentId?: string;
    semesterNo?: number;
    regulationId?: string;
    approve?: boolean;
    note?: string;
  };
  if (!body.studentId || !body.semesterNo || !body.regulationId) {
    return fail("VALIDATION", "studentId, semesterNo and regulationId are required", 400);
  }
  const studentId = body.studentId;
  const approve = body.approve !== false;

  // ── Department scope guard ──
  if (!UNRESTRICTED.has(auth.role)) {
    const { rows: callerRows } = await query<{ department_id: string | null }>(
      `SELECT department_id::text FROM public.users WHERE id = $1::uuid`,
      [auth.userId],
    );
    const { rows: stuRows } = await query<{ department_id: string | null }>(
      `SELECT u.department_id::text FROM public.users u WHERE u.id = $1::uuid`,
      [studentId],
    );
    const callerDept = callerRows[0]?.department_id ?? null;
    const stuDept = stuRows[0]?.department_id ?? null;
    if (callerDept !== stuDept) {
      return fail("FORBIDDEN", "Outside your department — HoD may only approve their branch", 403);
    }
  }

  const { rows: pending } = await query<{ id: string }>(
    `SELECT id::text FROM public.student_course_registrations
      WHERE student_id = $1::uuid AND regulation_id = $2 AND semester_no = $3 AND status = 'PENDING_HOD'`,
    [studentId, body.regulationId, body.semesterNo],
  );
  if (pending.length === 0) {
    return fail("NO_PENDING", "No PENDING_HOD courses for this student", 404);
  }

  await withOutboxTransaction(
    async (tx) => {
      const nextStatus = approve ? "APPROVED" : "RETURNED";
      await tx.query(
        `UPDATE public.student_course_registrations
            SET status = $1, hod_approved_at = NOW(), hod_approved_by = $2::uuid
          WHERE id = ANY($3::uuid[])`,
        [nextStatus, auth.userId, pending.map((r) => r.id)],
      );
    },
    approve
      ? {
          tenantId: TENANT,
          eventType: "REGISTRATION_HOD_APPROVED",
          payload: { studentId, regulationId: body.regulationId, semesterNo: body.semesterNo, approvedBy: auth.userId },
        }
      : undefined,
    undefined,
    {
      tenantId: TENANT,
      actorId: auth.userId,
      actorRole: auth.role,
      actionKey: approve ? "registration.hod_approved" : "registration.hod_returned",
      payloadSnapshot: { studentId, courseCount: pending.length, note: body.note?.slice(0, 500) },
    },
  );

  return ok({ decision: approve ? "approved" : "returned", nextStatus: approve ? "APPROVED" : "RETURNED", courseCount: pending.length });
}

export const POST = withApiChain(implPost, {
  route: "/api/hod/registrations/approve",
  auth: "user",
  requiredRole: ["hod", "principal", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "registration_hod_approve", maxRequests: 120, windowMs: 60_000 },
});
