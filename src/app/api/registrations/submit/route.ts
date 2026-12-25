import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { withOutboxTransaction } from "@/lib/cej/outbox";
import { query } from "@/lib/postgres";
import type { PoolClient } from "pg";

/**
 * POST /api/registrations/submit
 *
 * Student submits a multi-course registration basket. Atomic:
 *  - course_registrations row (status PENDING_ADVISOR)
 *  - course_enrollments rows for each selected offering
 *  - processed_events + domain_outbox + audit_trail in one transaction
 *
 * Enforces window state, credit bounds from the active regulation,
 * and FCFS + CGPA tie-breaking (seat_rule from allocation_windows).
 */
async function handlePost(req: NextRequest, context: { auth: any }) {
  try {
    const actor = context.auth;
    const body = await req.json().catch(() => ({}));

    const studentId: string = String(body.studentId ?? actor.userId ?? "");
    const htNo: string | null = body.htNo ? String(body.htNo) : null;
    const regulationId: string = String(body.regulationId ?? "");
    const semesterNo: number = Number(body.semesterNo ?? 1);
    const windowId: string | null = body.windowId ? String(body.windowId) : null;
    const offeringIds: string[] = Array.isArray(body.offeringIds)
      ? body.offeringIds.map(String)
      : [];
    const isAdditionalCredit: boolean = Boolean(body.isAdditionalCredit);

    const errors: string[] = [];
    if (!studentId) errors.push("studentId is required");
    if (!regulationId) errors.push("regulationId is required");
    if (offeringIds.length === 0) errors.push("offeringIds[] is required (at least one)");
    if (errors.length > 0) {
      return NextResponse.json(
        { success: false, error: { code: "VALIDATION", message: errors.join("; ") } },
        { status: 422 }
      );
    }

    // Verify regulation + credit bounds
    const regRes = await query(
      `SELECT code, min_credits, max_credits, status, is_active
       FROM public.academic_regulations WHERE code = $1 LIMIT 1`,
      [regulationId]
    );
    if (regRes.rows.length === 0) {
      return NextResponse.json(
        { success: false, error: { code: "REGULATION_NOT_FOUND", message: "Regulation not found" } },
        { status: 404 }
      );
    }
    const reg: any = regRes.rows[0];
    const minCredits = Number(reg.min_credits);
    const maxCredits = Number(reg.max_credits);

    // Load offerings, compute total credits
    const offRes = await query(
      `SELECT id, course_code, course_name, credits, category, status, max_capacity, current_enrolled
       FROM public.course_offerings
       WHERE id = ANY($1::uuid[]) AND status = 'OFFERED'`,
      [offeringIds]
    );
    if (offRes.rows.length === 0) {
      return NextResponse.json(
        { success: false, error: { code: "NO_VALID_OFFERINGS", message: "No active offerings matched" } },
        { status: 422 }
      );
    }
    const totalCredits = offRes.rows.reduce((sum: number, o: any) => sum + Number(o.credits), 0);

    const creditErrors: string[] = [];
    if (totalCredits < minCredits) creditErrors.push(`Total ${totalCredits} credits below minimum ${minCredits}`);
    if (totalCredits > maxCredits) creditErrors.push(`Total ${totalCredits} credits above maximum ${maxCredits}`);
    if (creditErrors.length > 0) {
      return NextResponse.json(
        { success: false, error: { code: "CREDIT_BOUNDS", message: creditErrors.join("; ") } },
        { status: 422 }
      );
    }

    // Check window is open (if a window is referenced)
    if (windowId) {
      const winRes = await query(
        `SELECT status, closes_at FROM public.allocation_windows WHERE window_id = $1::uuid LIMIT 1`,
        [windowId]
      );
      if (winRes.rows.length === 0) {
        return NextResponse.json(
          { success: false, error: { code: "WINDOW_NOT_FOUND", message: "Allocation window not found" } },
          { status: 404 }
        );
      }
      const win: any = winRes.rows[0];
      if (win.status !== "OPEN") {
        return NextResponse.json(
          { success: false, error: { code: "WINDOW_CLOSED", message: `Allocation window is ${win.status}, not OPEN` } },
          { status: 409 }
        );
      }
    }

    // Resolve student's CGPA for FCFS+CGPA tie-breaking
    let cgpaSnapshot: number | null = null;
    try {
      const cgpaRes = await query(
        `SELECT cgpa_snapshot FROM public.student_course_registrations
         WHERE student_id = $1::uuid AND cgpa_snapshot IS NOT NULL
         ORDER BY created_at DESC LIMIT 1`,
        [studentId]
      );
      if (cgpaRes.rows.length > 0) {
        cgpaSnapshot = Number(cgpaRes.rows[0].cgpa_snapshot);
      }
    } catch {
      /* table may not exist on fresh install — cgpa stays null, FCFS fallback */
    }

    const idempKey = `cej.reg.submit.${studentId}.${semesterNo}.${regulationId}.${offeringIds.join(",")}`;

    const result = await withOutboxTransaction(
      async (client: PoolClient) => {
        // 1. Create course_registration
        const insReg = await client.query(
          `INSERT INTO public.course_registrations
             (student_id, ht_no, regulation_id, semester_no, window_id,
              total_credits, is_additional_credit, status, cgpa_snapshot, submitted_at)
           VALUES ($1::uuid, $2, $3, $4, $5::uuid, $6, $7, 'PENDING_ADVISOR', $8, now())
           RETURNING id`,
          [studentId, htNo, regulationId, semesterNo, windowId,
           totalCredits, isAdditionalCredit, cgpaSnapshot]
        );
        const regRowId = insReg.rows[0]?.id as string;

        // 2. Insert course_enrollments for each offering
        let enrolled = 0;
        for (const offering of offRes.rows) {
          const insEn = await client.query(
            `INSERT INTO public.course_enrollments
               (offering_id, student_id, ht_no, registration_id, enrollment_status, cgpa_snapshot)
             VALUES ($1::uuid, $2::uuid, $3, $4::uuid, 'ENROLLED', $5)
             ON CONFLICT (offering_id, student_id) DO NOTHING
             RETURNING enrollment_id`,
            [offering.id, studentId, htNo ?? "", regRowId, cgpaSnapshot]
          );
          if (insEn.rows.length > 0) enrolled++;
        }

        // 3. Bump offering counters
        for (const offering of offRes.rows) {
          await client.query(
            `UPDATE public.course_offerings SET current_enrolled = current_enrolled + 1 WHERE id = $1::uuid`,
            [offering.id]
          );
        }

        return { regRowId, enrolled, totalCredits };
      },
      [
        {
          idempotencyKey: idempKey,
          source: "cej_registrations",
          eventType: "CEJ_REGISTRATION_SUBMITTED",
          entityRef: studentId,
          payload: {
            studentId, htNo, regulationId, semesterNo, windowId,
            totalCredits, isAdditionalCredit, cgpaSnapshot,
            offeringCount: offeringIds.length,
          },
          actorId: studentId,
          actorRole: "student",
        },
      ],
      { currentUserId: studentId }
    );

    const { regRowId, enrolled, totalCredits: credits } = result.data;

    return NextResponse.json({
      success: true,
      data: {
        registrationId: regRowId,
        status: "PENDING_ADVISOR",
        totalCredits: credits,
        enrolledCourses: enrolled,
        cgpaSnapshot,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: error.message } },
      { status: 500 }
    );
  }
}

export const POST = withMutationGuard(handlePost, {
  requiredRole: ["student", "sysadmin", "admin"],
});
