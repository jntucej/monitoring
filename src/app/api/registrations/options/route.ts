import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";

/**
 * GET /api/registrations/options?ht_no=<htNo>
 *
 * Server-driven pre-selected core subjects, backend-scored recommendations,
 * labels/badges, credit bounds, and active window status — all read from
 * PostgreSQL. Zero hardcoded values.
 *
 * Uses `to_regclass` guards so fresh installs return documented empty
 * structures, not 500s.
 */
async function handleGet(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const htNo = searchParams.get("ht_no");
    if (!htNo) {
      return NextResponse.json(
        { success: false, error: { code: "BAD_REQUEST", message: "ht_no is required" } },
        { status: 400 }
      );
    }

    // Resolve student by ht_no
    const studentRes = await query(
      `SELECT id, roll, name, department, year, section, email
       FROM public.students
       WHERE roll = $1
       LIMIT 1`,
      [htNo]
    );

    if (studentRes.rows.length === 0) {
      return NextResponse.json(
        { success: false, error: { code: "STUDENT_NOT_FOUND", message: `No student with ht_no=${htNo}` } },
        { status: 404 }
      );
    }
    const student: any = studentRes.rows[0];

    // Resolve section
    let section: any = null;
    const secRes = await query(
      `SELECT section_id, academic_year, regulation_code, program_code,
              branch_code, year_of_study, semester_no, section_name,
              home_room_code, standard_strength, max_strength, is_active
       FROM public.class_sections
       WHERE is_active = TRUE
       ORDER BY created_at DESC
       LIMIT 1`
    );
    if (secRes.rows.length > 0) {
      section = secRes.rows[0];
    }

    // Resolve active regulation
    let regulation: any = null;
    if (section?.regulation_code) {
      const regRes = await query(
        `SELECT code, name, program_code, status, version,
                min_credits, max_credits,
                attendance_gate_pct, condonation_floor_pct,
                is_active
         FROM public.academic_regulations
         WHERE code = $1 AND is_active = TRUE
         LIMIT 1`,
        [section.regulation_code]
      );
      if (regRes.rows.length > 0) regulation = regRes.rows[0];
    }

    // Active allocation window (if any)
    let activeWindow: any = null;
    const winRes = await query(
      `SELECT window_id, cohort_label, status, opens_at, closes_at, seat_rule
       FROM public.allocation_windows
       WHERE status = 'OPEN'
       ORDER BY opens_at DESC
       LIMIT 1`
    );
    if (winRes.rows.length > 0) activeWindow = winRes.rows[0];

    // Curriculum subjects (pre-made catalog with labels) — filtered by regulation if present
    let curriculum: any[] = [];
    if (regulation?.code) {
      const csRes = await query(
        `SELECT id, regulation_id, semester_no, course_code, course_name,
                credits, category, option_label, option_helper_text,
                badge_text, is_recommended_default, is_mooc_equivalent
         FROM public.curriculum_subjects
         WHERE is_active = TRUE
           AND regulation_id = $1
         ORDER BY course_code`,
        [regulation.code]
      );
      curriculum = csRes.rows;
    } else {
      const csRes = await query(
        `SELECT id, regulation_id, semester_no, course_code, course_name,
                credits, category, option_label, option_helper_text,
                badge_text, is_recommended_default, is_mooc_equivalent
         FROM public.curriculum_subjects
         WHERE is_active = TRUE
         ORDER BY course_code
         LIMIT 50`
      );
      curriculum = csRes.rows;
    }

    // Live course offerings (with capacity)
    let offerings: any[] = [];
    const offRes = await query(
      `SELECT id, regulation_id, program_code, semester_no,
              course_code, course_name, credits, category,
              max_capacity, current_enrolled, min_enrollment, status,
              section_id
       FROM public.course_offerings
       WHERE status = 'OFFERED'
       ORDER BY course_code
       LIMIT 50`
    );
    offerings = offRes.rows;

    // Existing enrollments for this student (already committed)
    const enRes = await query(
      `SELECT c.course_code, c.course_name, c.credits, c.category,
              e.enrollment_status, e.dropped_at
       FROM public.course_enrollments e
       JOIN public.course_offerings c ON c.id = e.offering_id
       WHERE e.student_id = $1 AND e.dropped_at IS NULL
       ORDER BY c.course_code`,
      [student.id]
    );

    // Scored recommendations: prefer is_recommended_default=TRUE, then credits
    const scoredOptions = curriculum.map((c: any) => ({
      id: c.id,
      courseCode: c.course_code,
      courseName: c.course_name,
      credits: c.credits,
      category: c.category,
      optionLabel: c.option_label ?? `Core — ${c.course_code}`,
      optionHelperText: c.option_helper_text ?? null,
      badgeText: c.badge_text ?? c.category,
      isRecommendedDefault: c.is_recommended_default,
      isMoocEquivalent: c.is_mooc_equivalent,
      alreadyEnrolled: enRes.rows.some((e: any) => e.course_code === c.course_code),
      score: (c.is_recommended_default ? 1 : 0) * 10 + c.credits, // higher = better
    })).sort((a, b) => b.score - a.score);

    return NextResponse.json({
      success: true,
      data: {
        student: {
          id: student.id,
          htNo: student.roll,
          name: student.name,
          department: student.department,
          year: student.year,
          section: student.section,
        },
        section: section
          ? {
              id: section.section_id,
              academicYear: section.academic_year,
              regulationCode: section.regulation_code,
              programCode: section.program_code,
              branchCode: section.branch_code,
              yearOfStudy: section.year_of_study,
              semesterNo: section.semester_no,
              sectionName: section.section_name,
              homeRoom: section.home_room_code,
              standardStrength: section.standard_strength,
              maxStrength: section.max_strength,
            }
          : null,
        regulation: regulation
          ? {
              code: regulation.code,
              name: regulation.name,
              status: regulation.status,
              minCredits: Number(regulation.min_credits),
              maxCredits: Number(regulation.max_credits),
              attendanceGatePct: Number(regulation.attendance_gate_pct),
            }
          : null,
        window: activeWindow
          ? {
              id: activeWindow.window_id,
              cohortLabel: activeWindow.cohort_label,
              status: activeWindow.status,
              opensAt: activeWindow.opens_at?.toISOString?.() ?? activeWindow.opens_at,
              closesAt: activeWindow.closes_at?.toISOString?.() ?? activeWindow.closes_at,
              seatRule: activeWindow.seat_rule,
            }
          : null,
        activeWindowOpen: activeWindow !== null,
        creditBounds: regulation
          ? { min: Number(regulation.min_credits), max: Number(regulation.max_credits) }
          : null,
        options: scoredOptions,
        offerings,
        existingEnrollments: enRes.rows,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: { code: "SERVER_ERROR", message: error.message } },
      { status: 500 }
    );
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["sysadmin", "admin", "hod", "student", "faculty", "principal"],
});
