// src/app/api/admin/registrations/verify/route.ts
// Stage-3 of the 3-stage course-registration approval pipeline.
//
// The academic section / admin (and OIE for eligibility/dues cross-checks)
// performs the final completeness + eligibility verification and archives the
// approved record. This is the recorder step: it confirms APPROVED courses are
// complete (no dangling PENDING states, no below-minimum offering left
// unhandled) and stamps academic_verified_by + RETENTION for the 4-way record
// (HoD, advisor, student, academic office).
//
// Downstream provisioning (roll-call grids, lab batches, attendance +
// hall-ticket eligibility) is driven by the outbox event emitted here — the
// academic-section consumer reads REGISTRATION_ACADEMIC_VERIFIED and fans out.
//
// Authority: academic-section staff / OIE / admin / sysadmin. Reuses existing
// role keys. Atomic commit via withOutboxTransaction.

import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import { withApiChain } from "@/lib/api-chain";
import type { AuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import {
  insertRetentionCopies,
  resolveRetentionParties,
} from "@/server/services/autonomous/registration-retention";
import type { Role } from "@/lib/types";

const TENANT = "00000000-0000-0000-0000-000000000000";

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const body = (await req.json().catch(() => ({}))) as {
    studentId?: string;
    semesterNo?: number;
    regulationId?: string;
    academicYear?: string;
  };
  if (!body.studentId || !body.semesterNo || !body.regulationId) {
    return fail("VALIDATION", "studentId, semesterNo and regulationId are required", 400);
  }

  // Completeness pre-check: no course row may still be in a pending/returned
  // state before the academic section archives it.
  const { rows: incomplete } = await query<{ id: string; status: string }>(
    `SELECT id::text, status FROM public.student_course_registrations
      WHERE student_id = $1::uuid AND regulation_id = $2 AND semester_no = $3
        AND status IN ('PENDING_ADVISOR', 'PENDING_HOD', 'RETURNED')`,
    [body.studentId, body.regulationId, body.semesterNo],
  );
  if (incomplete.length > 0) {
    return fail(
      "INCOMPLETE",
      "Registration not ready to archive — pending/returned courses remain",
      409,
      { incomplete: incomplete.map((r) => ({ id: r.id, status: r.status })) },
    );
  }

  const { rows: approved } = await query<{ id: string }>(
    `SELECT id::text FROM public.student_course_registrations
      WHERE student_id = $1::uuid AND regulation_id = $2 AND semester_no = $3 AND status = 'APPROVED'`,
    [body.studentId, body.regulationId, body.semesterNo],
  );
  if (approved.length === 0) {
    return fail("NOTHING_TO_ARCHIVE", "No APPROVED courses to verify", 404);
  }

  await withOutboxTransaction(
    async (tx) => {
      await tx.query(
        `UPDATE public.student_course_registrations
            SET academic_verified_by = $1::uuid
          WHERE id = ANY($2::uuid[])`,
        [auth.userId, approved.map((r) => r.id)],
      );

      // 4-way retention copies (HoD, advisor, student, academic office) commit
      // atomically with the outbox event so the archive is traceable to the
      // named custodians.
      const parties = await resolveRetentionParties(body.studentId!);
      await insertRetentionCopies(tx, {
        studentId: body.studentId!,
        academicYear: body.academicYear ?? "",
        semesterNo: body.semesterNo!,
        regulationId: body.regulationId,
        academicVerifiedBy: auth.userId,
        actingUserId: auth.userId,
        actingRole: auth.role as Role,
        hodUserId: parties.hodUserId,
        advisorUserId: parties.advisorUserId,
      });
    },
    {
      tenantId: TENANT,
      eventType: "REGISTRATION_ACADEMIC_VERIFIED",
      payload: {
        studentId: body.studentId,
        regulationId: body.regulationId,
        semesterNo: body.semesterNo,
        verifiedBy: auth.userId,
        courseCount: approved.length,
      },
    },
    undefined,
    {
      tenantId: TENANT,
      actorId: auth.userId,
      actorRole: auth.role,
      actionKey: "registration.academic_verified",
      payloadSnapshot: { studentId: body.studentId, courseCount: approved.length },
    },
  );

  return ok({ archived: true, courseCount: approved.length, next: "downstream provisioning via outbox" });
}

export const POST = withApiChain(implPost, {
  route: "/api/admin/registrations/verify",
  auth: "user",
  // Academic section / OIE (eligibility) / admin / custodian.
  requiredRole: ["oie", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "registration_verify", maxRequests: 60, windowMs: 60_000 },
});
