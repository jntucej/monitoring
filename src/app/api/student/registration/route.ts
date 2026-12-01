import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { verifyStudentRegistration } from "@/server/services/autonomous/course-registration";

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

  const verification = await verifyStudentRegistration(auth.userId, regulationId, semesterNo, offeringIds);
  if (!verification.passed) {
    return fail("VERIFICATION_FAILED", "Course registration verification failed", 400, { blockers: verification.blockers });
  }

  // Insert or upsert registrations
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

  return ok({
    success: true,
    totalCredits: verification.totalCredits,
    status: verification.requiresApproval ? 'PENDING_ADVISOR' : 'APPROVED',
    message: verification.requiresApproval ? 'Registration submitted for faculty advisor approval.' : 'Registration successfully approved.',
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
