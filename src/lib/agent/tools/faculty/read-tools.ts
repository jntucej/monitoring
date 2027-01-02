// src/lib/agent/tools/faculty/read-tools.ts
// Faculty Role Intelligence — READ-ONLY retrieval tools.

import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { resolveFacultyAssignmentContext } from "@/lib/faculty/context-resolver";
import type { FacultyAssignmentContext } from "@/lib/faculty/types";

function retrievedAt(): string {
  return new Date().toISOString();
}
function source(module: string): { module: string; retrievedAt: string } {
  return { module, retrievedAt: retrievedAt() };
}

type ReadOutcome<T> =
  | { ok: true; data: T; source: { module: string; retrievedAt: string } }
  | {
      ok: false;
      reason: string;
      message: string;
      source: { module: string; retrievedAt: string };
    };

function okResult<T>(module: string, data: T): ReadOutcome<T> {
  return { ok: true, data, source: source(module) };
}
function failResult(
  module: string,
  reason: string,
  message: string,
): ReadOutcome<never> {
  return { ok: false, reason, message, source: source(module) };
}

async function safeContext(
  auth: AuthContext,
): Promise<
  | { ok: true; ctx: FacultyAssignmentContext }
  | { ok: false; outcome: ReadOutcome<never> }
> {
  try {
    const ctx = await resolveFacultyAssignmentContext(auth);
    return { ok: true, ctx };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "CONTEXT_RESOLUTION_FAILURE";
    return {
      ok: false,
      outcome: failResult(
        "faculty.context",
        msg,
        "Your faculty context could not be resolved right now.",
      ),
    };
  }
}

export async function getFacultyContext(
  auth: AuthContext,
): Promise<ReadOutcome<FacultyAssignmentContext>> {
  const guarded = await safeContext(auth);
  if (!guarded.ok) return guarded.outcome;
  return okResult("faculty.context", guarded.ctx);
}

export async function getFacultyAssignments(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  const guarded = await safeContext(auth);
  if (!guarded.ok) return guarded.outcome;
  const ctx = guarded.ctx;
  return okResult("faculty.assignments", {
    classes: ctx.classes,
    subjects: ctx.subjects,
    facultyId: ctx.facultyId,
    departmentId: ctx.departmentId,
  });
}

export async function getFacultyTimetable(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  const guarded = await safeContext(auth);
  if (!guarded.ok) return guarded.outcome;
  return okResult("faculty.timetable", {
    scheduledSessions: guarded.ctx.scheduledSessions,
  });
}

export async function getFacultyRoster(
  auth: AuthContext,
  args: Record<string, unknown>,
): Promise<ReadOutcome<unknown>> {
  const guarded = await safeContext(auth);
  if (!guarded.ok) return guarded.outcome;
  const ctx = guarded.ctx;
  const classIds = ctx.classes.map((c) => c.classId);
  if (classIds.length === 0)
    return okResult("faculty.roster", { classes: [], students: [] });
  const requestedClass = typeof args.classId === "string" ? args.classId : null;
  const targetClasses =
    requestedClass && classIds.includes(requestedClass)
      ? [requestedClass]
      : classIds;
  try {
    const { rows } = await query<{
      id: string;
      unique_id: string;
      name: string;
    }>(
      `SELECT u.id, u.unique_id, u.name FROM public.users u JOIN public.student_details sd ON sd.user_id = u.id WHERE u.role = 'student' AND sd.class_id = ANY($1::uuid[]) ORDER BY u.name`,
      [targetClasses],
    );
    return okResult("faculty.roster", {
      classIds: targetClasses,
      students: rows,
    });
  } catch (err) {
    return failResult(
      "faculty.roster",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "roster retrieval failed",
    );
  }
}

export async function getFacultyAttendance(
  auth: AuthContext,
  args: Record<string, unknown>,
): Promise<ReadOutcome<unknown>> {
  const guarded = await safeContext(auth);
  if (!guarded.ok) return guarded.outcome;
  const ctx = guarded.ctx;
  const classIds = ctx.classes.map((c) => c.classId);
  if (classIds.length === 0)
    return okResult("faculty.attendance", { records: [] });
  const date = typeof args.date === "string" ? args.date : null;
  try {
    let sql = `SELECT ar.id, ar.person_id, u.name, u.unique_id, ar.class_id, ar.date::text, ar.status FROM public.attendance_records ar JOIN public.users u ON u.id = ar.person_id WHERE ar.class_id = ANY($1::uuid[])`;
    const params: unknown[] = [classIds];
    if (date) {
      sql += ` AND ar.date = $${params.length + 1}::date`;
      params.push(date);
    }
    sql += " ORDER BY ar.date DESC, u.name LIMIT 200";
    const { rows } = await query(sql, params);
    return okResult("faculty.attendance", { classIds, date, records: rows });
  } catch (err) {
    return failResult(
      "faculty.attendance",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "attendance retrieval failed",
    );
  }
}

export async function getFacultyMarks(
  auth: AuthContext,
  args: Record<string, unknown>,
): Promise<ReadOutcome<unknown>> {
  const guarded = await safeContext(auth);
  if (!guarded.ok) return guarded.outcome;
  const ctx = guarded.ctx;
  const classIds = ctx.classes.map((c) => c.classId);
  if (classIds.length === 0) return okResult("faculty.marks", { marks: [] });
  const classId =
    typeof args.classId === "string" && classIds.includes(args.classId)
      ? args.classId
      : null;
  const target = classId ? [classId] : classIds;
  try {
    const { rows } = await query(
      `SELECT m.id, m.student_id, u.unique_id AS roll, u.name, m.subject_code, m.exam_type, m.academic_year, m.term, m.max_marks, m.score, m.status, m.submitted_at FROM public.marks m JOIN public.users u ON u.id = m.student_id WHERE m.class_id = ANY($1::uuid[]) ORDER BY m.exam_type, m.academic_year, m.subject_code, u.name LIMIT 500`,
      [target],
    );
    return okResult("faculty.marks", { classIds: target, marks: rows });
  } catch (err) {
    return failResult(
      "faculty.marks",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "marks retrieval failed",
    );
  }
}

export async function getFacultyMentees(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT ma.mentee_id, u.name, u.unique_id, ma.status, ma.academic_year FROM public.mentee_assignments ma JOIN public.users u ON u.id = ma.mentee_id WHERE ma.mentor_id = $1 AND ma.status = 'ACTIVE' ORDER BY u.unique_id`,
      [auth.userId],
    );
    return okResult("faculty.mentees", { mentees: rows });
  } catch (err) {
    return failResult(
      "faculty.mentees",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "mentees retrieval failed",
    );
  }
}

export async function getFacultyClassSessionStatus(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  const guarded = await safeContext(auth);
  if (!guarded.ok) return guarded.outcome;
  const ctx = guarded.ctx;
  const classIds = ctx.classes.map((c) => c.classId);
  try {
    const { rows } = await query(
      `SELECT cs.id, cs.class_id, cs.subject_code, cs.weekday, cs.start_time::text, cs.end_time::text, cs.room, cs.status FROM public.class_schedule cs WHERE cs.class_id = ANY($1::uuid[]) AND cs.status = 'active' ORDER BY cs.weekday, cs.start_time`,
      [classIds.length ? classIds : ["00000000-0000-0000-0000-000000000000"]],
    );
    return okResult("faculty.class_sessions", { sessions: rows });
  } catch (err) {
    return failResult(
      "faculty.class_sessions",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "class session retrieval failed",
    );
  }
}

export async function getFacultyStudyMaterials(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT id, title, subject_code, class_id, file_url, created_at FROM public.study_materials WHERE uploaded_by = $1 ORDER BY created_at DESC LIMIT 50`,
      [auth.userId],
    );
    return okResult("faculty.study_materials", { materials: rows });
  } catch (err) {
    return failResult(
      "faculty.study_materials",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "study materials retrieval failed",
    );
  }
}

export async function getFacultyCirculars(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT c.id, c.title, c.circular_no, c.issued_by, c.deadline, c.action_required, c.status FROM public.circular_requests c JOIN public.campus_feed_receipts r ON r.feed_id = c.feed_item_id AND r.user_id = $1::uuid WHERE c.status = 'published' ORDER BY c.action_required DESC, c.deadline ASC NULLS LAST LIMIT 25`,
      [auth.userId],
    );
    return okResult("faculty.circulars", { items: rows });
  } catch (err) {
    return failResult(
      "faculty.circulars",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "circulars retrieval failed",
    );
  }
}

export async function getFacultyAnnouncements(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT id, title, body, created_at FROM public.announcements WHERE is_active = TRUE ORDER BY created_at DESC LIMIT 20`,
    );
    return okResult("faculty.announcements", { items: rows });
  } catch (err) {
    return failResult(
      "faculty.announcements",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "announcements retrieval failed",
    );
  }
}

export async function getFacultySupportTickets(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT id, subject, status, priority, created_at FROM public.support_tickets WHERE (raised_by = $1 OR on_behalf_of_id = $1) ORDER BY created_at DESC LIMIT 25`,
      [auth.userId],
    );
    return okResult("faculty.support_tickets", { tickets: rows });
  } catch (err) {
    return failResult(
      "faculty.support_tickets",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "support tickets retrieval failed",
    );
  }
}

export async function getFacultyAiMissions(
  auth: AuthContext,
  args: Record<string, unknown>,
): Promise<ReadOutcome<unknown>> {
  try {
    const { listFacultyMissions } = await import("@/lib/faculty/mission");
    const status =
      typeof args.status === "string" ? (args.status as any) : undefined;
    const limit = typeof args.limit === "number" ? args.limit : 50;
    const offset = typeof args.offset === "number" ? args.offset : 0;
    const missions = await listFacultyMissions({ auth, status, limit, offset });
    return okResult("faculty.ai_missions", { missions });
  } catch (err) {
    return failResult(
      "faculty.ai_missions",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "missions retrieval failed",
    );
  }
}

export async function getFacultyDashboard(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  const guarded = await safeContext(auth);
  if (!guarded.ok) return guarded.outcome;
  const ctx = guarded.ctx;
  return okResult("faculty.dashboard", {
    facultyId: ctx.facultyId,
    facultyName: ctx.facultyName,
    departmentId: ctx.departmentId,
    classCount: ctx.classes.length,
    subjectCount: ctx.subjects.length,
    upcomingSessions: ctx.scheduledSessions.filter(
      (s) => s.attendanceMarked === false,
    ).length,
    pendingDisputes: ctx.pendingOperations.length,
  });
}

export async function getFacultyAttendanceDisputes(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  const guarded = await safeContext(auth);
  if (!guarded.ok) return guarded.outcome;
  const ctx = guarded.ctx;
  const classIds = ctx.classes.map((c) => c.classId);
  if (classIds.length === 0)
    return okResult("faculty.attendance_disputes", { disputes: [] });
  try {
    const { rows } = await query(
      `SELECT ad.id, ad.person_id, u.name, u.unique_id, ad.date::text, ad.reason, ad.evidence, ad.status, ad.resolution, ad.created_at::text
         FROM public.attendance_disputes ad
         JOIN public.users u ON u.id = ad.person_id
         JOIN public.student_details sd ON sd.user_id = u.id
        WHERE sd.class_id = ANY($1::uuid[]) AND ad.status IN ('OPEN','IN_REVIEW')
        ORDER BY ad.created_at DESC LIMIT 50`,
      [classIds],
    );
    return okResult("faculty.attendance_disputes", { disputes: rows });
  } catch (err) {
    return failResult(
      "faculty.attendance_disputes",
      "RETRIEVAL_FAILED",
      err instanceof Error
        ? err.message
        : "attendance disputes retrieval failed",
    );
  }
}

export async function getFacultyInternalExamProposals(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT id, class_id, subject_code, proposed_date::text, status, approved_by, approved_at::text, created_at::text
         FROM public.internal_exam_proposals
        WHERE faculty_id = $1::uuid
        ORDER BY proposed_date DESC LIMIT 50`,
      [auth.userId],
    );
    return okResult("faculty.internal_exam_proposals", { proposals: rows });
  } catch (err) {
    return failResult(
      "faculty.internal_exam_proposals",
      "RETRIEVAL_FAILED",
      err instanceof Error
        ? err.message
        : "internal exam proposals retrieval failed",
    );
  }
}

export async function getFacultyAssignmentGradingProgress(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  const guarded = await safeContext(auth);
  if (!guarded.ok) return guarded.outcome;
  const ctx = guarded.ctx;
  const classIds = ctx.classes.map((c) => c.classId);
  if (classIds.length === 0)
    return okResult("faculty.assignment_grading", { assignments: [] });
  try {
    const { rows } = await query(
      `SELECT a.id, a.title, a.subject_code, a.class_id, a.due_date::text, a.status,
              (SELECT COUNT(*) FROM public.assignment_submissions s WHERE s.assignment_id = a.id) AS submission_count,
              (SELECT COUNT(*) FROM public.assignment_submissions s WHERE s.assignment_id = a.id AND s.grade IS NOT NULL) AS graded_count
         FROM public.assignments a
        WHERE a.class_id = ANY($1::uuid[]) AND a.created_by = $2::uuid
        ORDER BY a.due_date DESC NULLS LAST LIMIT 50`,
      [classIds, auth.userId],
    );
    return okResult("faculty.assignment_grading", { assignments: rows });
  } catch (err) {
    return failResult(
      "faculty.assignment_grading",
      "RETRIEVAL_FAILED",
      err instanceof Error
        ? err.message
        : "assignment grading retrieval failed",
    );
  }
}

export async function getFacultyMenteePendingActions(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT ma.mentee_id, u.name, u.unique_id, ma.status, ma.academic_year,
              (SELECT COUNT(*) FROM public.mentee_actions ma2 WHERE ma2.mentee_id = ma.mentee_id AND ma2.status = 'PENDING') AS pending_action_count
         FROM public.mentee_assignments ma
         JOIN public.users u ON u.id = ma.mentee_id
        WHERE ma.mentor_id = $1::uuid AND ma.status = 'ACTIVE'
        ORDER BY u.unique_id LIMIT 50`,
      [auth.userId],
    );
    return okResult("faculty.mentee_pending_actions", { mentees: rows });
  } catch (err) {
    // mentee_actions table may not exist; fall back to basic mentee list
    try {
      const { rows } = await query(
        `SELECT ma.mentee_id, u.name, u.unique_id, ma.status, ma.academic_year
           FROM public.mentee_assignments ma
           JOIN public.users u ON u.id = ma.mentee_id
          WHERE ma.mentor_id = $1::uuid AND ma.status = 'ACTIVE'
          ORDER BY u.unique_id LIMIT 50`,
        [auth.userId],
      );
      return okResult("faculty.mentee_pending_actions", { mentees: rows });
    } catch (err2) {
      return failResult(
        "faculty.mentee_pending_actions",
        "RETRIEVAL_FAILED",
        err2 instanceof Error
          ? err2.message
          : "mentee pending actions retrieval failed",
      );
    }
  }
}

export async function getFacultyClassReviews(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT id, session_date::text, class_ids, present_counts, rating, note, escalated_to_dean, created_at::text
         FROM public.class_reviews
        WHERE faculty_id = $1::uuid
        ORDER BY session_date DESC LIMIT 30`,
      [auth.userId],
    );
    return okResult("faculty.class_reviews", { reviews: rows });
  } catch (err) {
    return failResult(
      "faculty.class_reviews",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "class reviews retrieval failed",
    );
  }
}

export async function getFacultyCampusFeed(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT cfi.id, cfi.kind, cfi.title, cfi.body_md, cfi.priority, cfi.posted_at::text, cfi.expires_at::text,
              cfr.seen_at::text, cfr.dismissed_at::text
         FROM public.campus_feed_items cfi
         LEFT JOIN public.campus_feed_receipts cfr ON cfr.feed_id = cfi.id AND cfr.user_id = $1::uuid
        WHERE cfi.status = 'active' AND (cfi.expires_at IS NULL OR cfi.expires_at > NOW())
        ORDER BY cfi.posted_at DESC LIMIT 25`,
      [auth.userId],
    );
    return okResult("faculty.campus_feed", { items: rows });
  } catch (err) {
    return failResult(
      "faculty.campus_feed",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "campus feed retrieval failed",
    );
  }
}

export async function getFacultyCalendarEvents(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT id, event_type, academic_year, occurs_at::text, payload, status
         FROM public.academic_calendar_events
        WHERE status = 'SCHEDULED' AND occurs_at >= NOW()
        ORDER BY occurs_at ASC LIMIT 25`,
    );
    return okResult("faculty.calendar_events", { events: rows });
  } catch (err) {
    return failResult(
      "faculty.calendar_events",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "calendar events retrieval failed",
    );
  }
}

export async function getFacultySubjectDetails(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  const guarded = await safeContext(auth);
  if (!guarded.ok) return guarded.outcome;
  const ctx = guarded.ctx;
  const subjectCodes = ctx.subjects.map((s) => s.subjectCode);
  if (subjectCodes.length === 0)
    return okResult("faculty.subject_details", { subjects: [] });
  try {
    const { rows } = await query(
      `SELECT code, label, department_id, color, is_active FROM public.subjects WHERE code = ANY($1::text[]) ORDER BY sort_order, code`,
      [subjectCodes],
    );
    return okResult("faculty.subject_details", { subjects: rows });
  } catch (err) {
    return failResult(
      "faculty.subject_details",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "subject details retrieval failed",
    );
  }
}

export async function getFacultyPermissionTickets(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT id, ticket_number, workflow_type, current_stage, status, sla_deadline::text, created_at::text
         FROM public.permission_tickets
        WHERE current_stage = 'faculty' AND status NOT IN ('APPROVED','REJECTED','CANCELLED')
        ORDER BY created_at DESC LIMIT 25`,
    );
    return okResult("faculty.permission_tickets", { tickets: rows });
  } catch (err) {
    return failResult(
      "faculty.permission_tickets",
      "RETRIEVAL_FAILED",
      err instanceof Error
        ? err.message
        : "permission tickets retrieval failed",
    );
  }
}

export async function getFacultyStudentAcademicHistory(
  auth: AuthContext,
  args: Record<string, unknown>,
): Promise<ReadOutcome<unknown>> {
  const guarded = await safeContext(auth);
  if (!guarded.ok) return guarded.outcome;
  const ctx = guarded.ctx;
  const classIds = ctx.classes.map((c) => c.classId);
  const studentId = typeof args.studentId === "string" ? args.studentId : null;
  if (!studentId)
    return failResult(
      "faculty.student_history",
      "MISSING_STUDENT_ID",
      "studentId is required",
    );
  try {
    const { rows: membership } = await query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM public.student_details WHERE user_id = $1::uuid AND class_id = ANY($2::uuid[])`,
      [
        studentId,
        classIds.length ? classIds : ["00000000-0000-0000-0000-000000000000"],
      ],
    );
    if (Number(membership[0]?.n || 0) === 0) {
      return failResult(
        "faculty.student_history",
        "OUT_OF_SCOPE",
        "Student is not in your assigned classes.",
      );
    }
    const { rows } = await query(
      `SELECT * FROM public.academic_history WHERE student_id = $1::uuid ORDER BY created_at DESC LIMIT 50`,
      [studentId],
    ).catch(() => ({ rows: [] as unknown[] }));
    return okResult("faculty.student_history", { studentId, records: rows });
  } catch (err) {
    return failResult(
      "faculty.student_history",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "student history retrieval failed",
    );
  }
}

// ── Registry aliases: classes and students ──────────────────────────────────
// The external MCP registry exposes faculty.get_my_classes and
// faculty.get_my_students. These wrap the existing faculty context/roster
// reads so advertised tools resolve to real data.

export async function getFacultyClasses(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  const guarded = await safeContext(auth);
  if (!guarded.ok) return guarded.outcome;
  const ctx = guarded.ctx;
  return okResult("faculty.classes", {
    classes: ctx.classes,
    subjects: ctx.subjects,
    facultyId: ctx.facultyId,
    departmentId: ctx.departmentId,
  });
}

export async function getFacultyStudents(
  auth: AuthContext,
  args: Record<string, unknown>,
): Promise<ReadOutcome<unknown>> {
  return getFacultyRoster(auth, args);
}
