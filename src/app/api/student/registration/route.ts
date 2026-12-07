import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { verifyStudentRegistration, autoGroupRegistration } from "@/server/services/autonomous/course-registration";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import { withIdempotency } from "@/lib/middleware/idempotency";

const TENANT = "00000000-0000-0000-0000-000000000000";

async function implGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const sp = req.nextUrl.searchParams;
  const semesterNo = parseInt(sp.get("semesterNo") ?? "1", 10);
  const regulationId = sp.get("regulationId") ?? "JJR23";
  const programCode = sp.get("programCode") ?? "CSE";

  const { rows: offerings } = await query<{
    id: string;
    course_code: string;
    course_name: string;
    credits: number;
    category: string;
    max_capacity: number;
    current_enrolled: number;
    status: string;
  }>(
    `SELECT id::text, course_code, course_name, credits, category, max_capacity, current_enrolled, status
       FROM public.course_offerings
      WHERE regulation_id = $1 AND semester_no = $2
      ORDER BY category, course_code`,
    [regulationId, semesterNo]
  );

  const { rows: registered } = await query<{
    id: string;
    course_offering_id: string;
    status: string;
    is_additional_credit: boolean;
  }>(
    `SELECT id::text, course_offering_id::text, status, is_additional_credit
       FROM public.student_course_registrations
      WHERE student_id = $1::uuid AND semester_no = $2`,
    [auth.userId, semesterNo]
  );

  return ok({
    regulationId,
    semesterNo,
    programCode,
    offerings,
    registered,
  });
}

async function implPost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const body = await req.json().catch(() => null);
  if (!body || !Array.isArray(body.courseOfferingIds) || !body.semesterNo) {
    return fail("VALIDATION", "courseOfferingIds array and semesterNo required", 400);
  }

  const semesterNo = Number(body.semesterNo);
  const regulationId = body.regulationId ?? "JJR23";
  const offeringIds: string[] = body.courseOfferingIds;

  // Idempotency: deterministic key so a re-submission is a no-op, not a
  // duplicate. (Client may supply one; we fall back to a stable composite.)
  const idempotencyKey =
    typeof body.idempotencyKey === "string" && body.idempotencyKey
      ? body.idempotencyKey
      : `reg-${auth.userId}-s${semesterNo}-${regulationId}`;
  const { deduplicated: alreadyProcessed } = await withIdempotency(
    idempotencyKey,
    "student_registration_upload",
    auth.userId,
  );

  const verification = await verifyStudentRegistration(auth.userId, regulationId, semesterNo, offeringIds);
  if (!verification.passed) {
    return fail("VERIFICATION_FAILED", "Course registration verification failed", 400, { blockers: verification.blockers });
  }

  // Core registration upsert (unchanged behaviour).
  for (const offeringId of offeringIds) {
    await query(
      `INSERT INTO public.student_course_registrations
         (student_id, regulation_id, semester_no, course_offering_id, status, is_additional_credit)
       VALUES ($1::uuid, $2, $3, $4::uuid, $5, $6)
       ON CONFLICT (student_id, course_offering_id) DO UPDATE
         SET status = EXCLUDED.status, updated_at = NOW()`,
      [
        auth.userId,
        regulationId,
        semesterNo,
        offeringId,
        verification.requiresApproval ? 'PENDING_ADVISOR' : 'APPROVED',
        verification.totalCredits > 22,
      ]
    );
  }

  // Auto-group into section + enrollments, atomic with a STUDENT_AUTO_GROUPED
  // outbox event + audit. Best-effort: if the cohort has no configured
  // sections yet, registration still succeeds (section mapping is a
  // follow-up), so we surface it without failing the core registration.
  let autoGroup: { sectionId: string; enrollmentCount: number; waitlisted: number } | null = null;
  let autoGroupNote: string | null = null;
  if (!alreadyProcessed) {
    try {
      autoGroup = await withOutboxTransaction(
        async (tx) => autoGroupRegistration(
          {
            tenantId: TENANT,
            studentId: auth.userId,
            htNo: String(body.htNo ?? ""),
            academicYear: String(body.academicYear ?? ""),
            regulationCode: regulationId,
            branchCode: String(body.branchCode ?? ""),
            yearOfStudy: Number(body.yearOfStudy ?? 1),
            semesterNo,
            preferredSection: body.preferredSection ? String(body.preferredSection) : undefined,
            cgpaSnapshot: body.cgpa != null ? Number(body.cgpa) : null,
            courseOfferingIds: offeringIds,
          },
          tx,
        ),
        {
          tenantId: TENANT,
          eventType: "STUDENT_AUTO_GROUPED",
          payload: {
            studentId: auth.userId,
            semesterNo,
            regulationId,
            sectionId: "", // patched below
            idempotencyKey,
          },
        },
        {
          tenantId: TENANT,
          watchType: "registration_advisor_review",
          entityId: auth.userId,
          assignedRole: "faculty",
          dueAt: new Date(Date.now() + 48 * 3600_000).toISOString(),
        },
        {
          tenantId: TENANT,
          actorId: auth.userId,
          actorRole: "student",
          actionKey: "registration.auto_grouped",
          payloadSnapshot: { idempotencyKey, semesterNo, regulationId },
        },
      );
    } catch (err) {
      // No sections configured for this cohort, or partial config — don't
      // fail the registration. Record why so the client can show it.
      autoGroupNote = err instanceof Error ? err.message : "auto-grouping skipped";
    }
  }

  return ok({
    success: true,
    totalCredits: verification.totalCredits,
    status: verification.requiresApproval ? 'PENDING_ADVISOR' : 'APPROVED',
    idempotencyKey,
    replay: alreadyProcessed,
    autoGroup,
    autoGroupNote,
    message: verification.requiresApproval
      ? 'Registration submitted for faculty advisor approval.'
      : 'Registration successfully approved.',
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/student/registration",
  auth: "user",
  requiredRole: ["student"],
});

export const POST = withApiChain(implPost, {
  route: "/api/student/registration",
  auth: "user",
  requiredRole: ["student"],
  csrf: true,
});
