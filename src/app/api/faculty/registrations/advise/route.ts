// src/app/api/faculty/registrations/advise/route.ts
// Stage-1 of the 3-stage course-registration approval pipeline.
//
// The faculty advisor/mentor approves a batch of a mentee's PENDING_ADVISOR
// course registrations, advancing each to PENDING_HOD. Scope: the advisor may
// only act on students who are their ACTIVE mentees (public.mentee_assignments),
// or through an active faculty delegation (leave-delegate fallback, so the
// advisor-review deadline_watch written at upload never stalls).
//
// Commit is atomic (withOutboxTransaction): PENDING_ADVISOR -> PENDING_HOD on
// the course rows + advisor_approved_at/_by stamps + REGISTRATION_ADVISOR_APPROVED
// outbox event + audit.

import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import { hasActiveDelegation } from "@/lib/institutional/workflow";

const TENANT = "00000000-0000-0000-0000-000000000000";

async function implGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const sp = req.nextUrl.searchParams;
  const studentId = sp.get("studentId");
  const semesterNo = parseInt(sp.get("semesterNo") ?? "1", 10);
  const regulationId = sp.get("regulationId");
  if (!studentId || !semesterNo || !regulationId) {
    return fail("VALIDATION", "studentId, semesterNo and regulationId are required", 400);
  }

  // ── Scope guard: advisor may only read their own mentees (or a delegate) ──
  const { rows: mentees } = await query<{ mentee_id: string }>(
    `SELECT mentee_id::text FROM public.mentee_assignments
      WHERE mentor_id = $1::uuid AND status = 'ACTIVE'`,
    [auth.userId],
  );
  const isMentee = mentees.some((m) => m.mentee_id === studentId);
  if (!isMentee) {
    const d = await hasActiveDelegation(auth.userId, "faculty", null).catch(() => ({ active: false, delegationId: null }));
    if (!d.active) {
      return fail("FORBIDDEN", "Not your mentee — advisor may only read their own group", 403);
    }
  }

  const { rows } = await query<{
    id: string;
    course_code: string;
    course_name: string;
    credits: number;
    category: string;
    status: string;
  }>(
    `SELECT scr.id::text, co.course_code, co.course_name, co.credits, co.category, scr.status
       FROM public.student_course_registrations scr
       JOIN public.course_offerings co ON co.id = scr.course_offering_id
      WHERE scr.student_id = $1::uuid AND scr.regulation_id = $2 AND scr.semester_no = $3
      ORDER BY co.course_code`,
    [studentId, regulationId, semesterNo],
  );
  return ok({ studentId, semesterNo, regulationId, registrations: rows });
}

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

  // ── Scope guard: advisor may only act on their own mentees (or a delegate) ──
  const { rows: mentees } = await query<{ mentee_id: string }>(
    `SELECT mentee_id::text FROM public.mentee_assignments
      WHERE mentor_id = $1::uuid AND status = 'ACTIVE'`,
    [auth.userId],
  );
  const isMentee = mentees.some((m) => m.mentee_id === studentId);
  let viaDelegation = false;
  if (!isMentee) {
    const d = await hasActiveDelegation(auth.userId, "faculty", null).catch(() => ({ active: false, delegationId: null }));
    viaDelegation = d.active;
    if (!viaDelegation) {
      return fail("FORBIDDEN", "Not your mentee — advisor may only approve their own group", 403);
    }
  }

  // The PENDING_ADVISOR course rows for this student + regulation + semester.
  const { rows: pending } = await query<{ id: string; status: string }>(
    `SELECT id::text, status FROM public.student_course_registrations
      WHERE student_id = $1::uuid AND regulation_id = $2 AND semester_no = $3 AND status = 'PENDING_ADVISOR'`,
    [studentId, body.regulationId, body.semesterNo],
  );
  if (pending.length === 0) {
    return fail("NO_PENDING", "No PENDING_ADVISOR courses for this student", 404);
  }

  await withOutboxTransaction(
    async (tx) => {
      const nextStatus = approve ? "PENDING_HOD" : "REJECTED";
      await tx.query(
        `UPDATE public.student_course_registrations
            SET status = $1, advisor_approved_at = NOW(), advisor_approved_by = $2::uuid
          WHERE id = ANY($3::uuid[])`,
        [nextStatus, auth.userId, pending.map((r) => r.id)],
      );
    },
    approve
      ? {
          tenantId: TENANT,
          eventType: "REGISTRATION_ADVISOR_APPROVED",
          payload: { studentId, regulationId: body.regulationId, semesterNo: body.semesterNo, approvedBy: auth.userId, viaDelegation },
        }
      : undefined,
    undefined,
    {
      tenantId: TENANT,
      actorId: auth.userId,
      actorRole: auth.role,
      actionKey: approve ? "registration.advisor_approved" : "registration.advisor_rejected",
      payloadSnapshot: { studentId, courseCount: pending.length, viaDelegation, note: body.note?.slice(0, 500) },
    },
  );

  return ok({ decision: approve ? "approved" : "rejected", nextStatus: approve ? "PENDING_HOD" : "REJECTED", courseCount: pending.length, viaDelegation });
}

export const GET = withApiChain(implGet, {
  route: "/api/faculty/registrations/advise",
  auth: "user",
  requiredRole: ["faculty", "hod", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "registration_advise_list", maxRequests: 120, windowMs: 60_000 },
});

export const POST = withApiChain(implPost, {
  route: "/api/faculty/registrations/advise",
  auth: "user",
  requiredRole: ["faculty", "hod", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "registration_advise", maxRequests: 120, windowMs: 60_000 },
});
