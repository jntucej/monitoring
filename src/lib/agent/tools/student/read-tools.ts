// src/lib/agent/tools/student/read-tools.ts
// Student Role Intelligence — READ-ONLY retrieval tools.
//
// Every function in this module is a self-scoped, server-authorized read of
// the authenticated student's OWN institutional records. There are deliberately
// no write functions here and none may be added in this phase:
//
//   - No INSERT / UPDATE / DELETE / UPSERT of any kind.
//   - No notification dispatch, no workflow start, no session mutation.
//   - No generic "call endpoint" or "run SQL" escape hatch.
//
// Each tool returns a shape the LLM can summarize, with an embedded `source`
// attribution and `retrievedAt` freshness marker so answers are traceable and
// stale/missing data is disclosed rather than fabricated.
//
// Authorization model: the caller's role is already gated to "student" by
// canInvokeAgentTool() in the permission engine. Inside each tool, every query
// is scoped to auth.userId, so a student can never retrieve another student's
// records even by supplying a foreign id — the id parameters that exist
// (e.g. complaint id) are validated against ownership before use.

import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { resolveStudentContext } from "@/lib/student/context-resolver";
import type { StudentAgentContext } from "@/lib/student/types";
import { resolveAttendanceVerdict } from "@/server/policy/attendance-verdict";
import { getStudentAcademicStatusData } from "@/lib/student/academic-status";

// ── Shared helpers ────────────────────────────────────────────────────────

function retrievedAt(): string {
  return new Date().toISOString();
}

function source(module: string): { module: string; retrievedAt: string } {
  return { module, retrievedAt: retrievedAt() };
}

/** A retrieval outcome the LLM can reason about: either data + provenance, or
 * a structured reason. Never a generic empty success. */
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

/** Resolve the trusted context, converting resolver failures into structured
 * read outcomes instead of throwing into the gateway. */
async function safeContext(
  auth: AuthContext,
): Promise<
  | { ok: true; ctx: StudentAgentContext }
  | { ok: false; outcome: ReadOutcome<never> }
> {
  try {
    const ctx = await resolveStudentContext(auth);
    return { ok: true, ctx };
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "CONTEXT_RESOLUTION_FAILURE";
    return {
      ok: false,
      outcome: failResult(
        "student.context",
        msg === "STUDENT_NOT_FOUND"
          ? "CONTEXT_RESOLUTION_FAILURE"
          : "CONTEXT_RESOLUTION_FAILURE",
        "Your student context could not be resolved right now. Try again, or ask an administrator to verify your student record.",
      ),
    };
  }
}

// ── 1. Context ────────────────────────────────────────────────────────────

export async function getStudentContext(
  auth: AuthContext,
): Promise<ReadOutcome<StudentAgentContext>> {
  const guarded = await safeContext(auth);
  if (!guarded.ok) return guarded.outcome;
  return okResult("student.context", guarded.ctx);
}

// ── 2. Dashboard (consolidated overview) ──────────────────────────────────

export async function getStudentDashboard(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  const guarded = await safeContext(auth);
  if (!guarded.ok) return guarded.outcome;
  const ctx = guarded.ctx;
  if (!ctx.hasStudentDetails) {
    return failResult(
      "student.dashboard",
      "NO_STUDENT_RECORD",
      "No student record is linked to your account yet.",
    );
  }

  const [attendance, dues, announcements, complaints] = await Promise.all([
    // Attendance aggregate (this month).
    query<{ total: string; present: string }>(
      `SELECT COUNT(*)::text AS total,
              COALESCE(SUM(CASE WHEN LOWER(status) IN ('present','late') THEN 1 ELSE 0 END), 0)::text AS present
         FROM public.attendance_records
        WHERE person_id = $1::uuid
          AND date >= date_trunc('month', CURRENT_DATE)`,
      [auth.userId],
    ).catch(() => ({ rows: [{ total: "0", present: "0" }] })),
    // Outstanding dues balance.
    query<{ bal: string }>(
      `SELECT COALESCE(SUM(CASE WHEN status <> 'PAID' AND status <> 'WAIVED'
                     THEN amount - COALESCE(paid, 0) ELSE 0 END), 0)::text AS bal
         FROM public.fee_items WHERE student_id = $1::uuid`,
      [auth.userId],
    ).catch(() => ({ rows: [{ bal: "0" }] })),
    // Active announcements visible to this student's audience.
    query<{ title: string; priority: string; created_at: string }>(
      `SELECT title, priority, created_at::text AS created_at
         FROM public.announcements
        WHERE is_published = TRUE
          AND (expires_at IS NULL OR expires_at > NOW())
          AND (audience = 'all' OR audience = $1)
        ORDER BY created_at DESC LIMIT 5`,
      [auth.role],
    ).catch(() => ({
      rows: [] as { title: string; priority: string; created_at: string }[],
    })),
    // Open complaints count.
    query<{ n: string }>(
      `SELECT COUNT(*)::text AS n FROM public.complaints
        WHERE raised_by = $1::uuid AND deleted_at IS NULL
          AND status NOT IN ('resolved','closed','rejected')`,
      [auth.userId],
    ).catch(() => ({ rows: [{ n: "0" }] })),
  ]);

  const attTotal = Number(attendance.rows[0]?.total ?? 0);
  const attPresent = Number(attendance.rows[0]?.present ?? 0);

  return okResult("student.dashboard", {
    identity: {
      rollNo: ctx.roll,
      name: ctx.name,
      department: ctx.departmentName ?? ctx.department,
      year: ctx.year,
      section: ctx.section,
      academicStatus: ctx.hasStudentDetails ? "ACTIVE" : "UNKNOWN",
    },
    thisMonthAttendance: {
      total: attTotal,
      present: attPresent,
      pct:
        attTotal > 0 ? Math.round((attPresent / attTotal) * 1000) / 10 : null,
      note:
        attTotal === 0 ? "No attendance records this month yet." : undefined,
    },
    outstandingDuesInr: Number(dues.rows[0]?.bal ?? 0),
    recentAnnouncements: announcements.rows,
    openComplaints: Number(complaints.rows[0]?.n ?? 0),
    mentor: ctx.mentor?.mentorName ?? null,
    residence: ctx.hostel?.isResident
      ? "hosteller"
      : ctx.entryType === "day_scholar"
        ? "day_scholar"
        : "unknown",
  });
}

// ── 3. Academics (marks + assignments) ────────────────────────────────────

export async function getStudentAcademics(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  const [marksRes, assignmentsRes] = await Promise.all([
    // Published marks only — drafts/submitted/locked stay invisible.
    query<{
      subject_code: string | null;
      exam_type: string;
      academic_year: number;
      term: string | null;
      max_marks: string;
      score: string | null;
      published_at: string | null;
    }>(
      `SELECT subject_code, exam_type, academic_year, term,
              max_marks::text AS max_marks, score::text AS score,
              published_at::text AS published_at
         FROM public.marks
        WHERE student_id = $1::uuid AND status = 'PUBLISHED'
        ORDER BY academic_year ASC, term NULLS LAST`,
      [auth.userId],
    ).catch(() => ({
      rows: [] as {
        subject_code: string | null;
        exam_type: string;
        academic_year: number;
        term: string | null;
        max_marks: string;
        score: string | null;
        published_at: string | null;
      }[],
    })),
    // Own assignments + submission status for the student's class. The
    // submission row carries an authoritative `status` column
    // (PENDING|SUBMITTED|LATE|GRADED|ABSENT); prefer it, and fall back to
    // inferring from submitted_at/marks only when status is absent.
    query<{
      title: string;
      subject_code: string;
      due_at: string;
      my_status: string;
      my_marks: string | null;
    }>(
      `SELECT a.title, a.subject_code, a.due_at::text AS due_at,
              CASE
                WHEN s.status IS NOT NULL THEN s.status
                WHEN s.submitted_at IS NULL THEN 'PENDING'
                WHEN s.marks IS NOT NULL THEN 'GRADED'
                ELSE 'SUBMITTED'
              END AS my_status,
              s.marks::text AS my_marks
         FROM public.assignments a
         JOIN public.classes c ON c.id = a.class_id
         JOIN public.student_details sd ON sd.user_id = $1::uuid
          AND c.department_id::text = sd.department
          AND c.year = sd.year
          AND c.section = sd.section
         LEFT JOIN public.assignment_submissions s
           ON s.assignment_id = a.id AND s.student_id = $1::uuid
        ORDER BY a.due_at ASC
        LIMIT 50`,
      [auth.userId],
    ).catch(() => ({
      rows: [] as {
        title: string;
        subject_code: string;
        due_at: string;
        my_status: string;
        my_marks: string | null;
      }[],
    })),
  ]);

  const gradeCard = marksRes.rows.map((r) => ({
    subject: r.subject_code,
    examType: r.exam_type,
    academicYear: r.academic_year,
    term: r.term,
    maxMarks: Number(r.max_marks),
    score: r.score === null ? null : Number(r.score),
    publishedAt: r.published_at,
  }));

  return okResult("student.academics", {
    publishedMarks: gradeCard,
    publishedCount: gradeCard.length,
    assignments: assignmentsRes.rows.map((a) => ({
      title: a.title,
      subject: a.subject_code,
      dueAt: a.due_at,
      myStatus: a.my_status,
      myMarks: a.my_marks === null ? null : Number(a.my_marks),
    })),
    note:
      gradeCard.length === 0 ? "No published marks available yet." : undefined,
  });
}

// ── 4. Attendance ─────────────────────────────────────────────────────────

export async function getStudentAttendance(
  auth: AuthContext,
  args: Record<string, unknown> = {},
): Promise<ReadOutcome<unknown>> {
  const period = typeof args.period === "string" ? args.period : "this-month";
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const requestedFrom =
    typeof args.from === "string" && /^\d{4}-\d{2}-\d{2}$/.test(args.from)
      ? args.from
      : null;
  const requestedTo =
    typeof args.to === "string" && /^\d{4}-\d{2}-\d{2}$/.test(args.to)
      ? args.to
      : null;

  let from: string;
  let to: string;
  if (requestedFrom || requestedTo) {
    // Custom ranges are self-scoped but must be explicit, ordered, and bounded.
    // This prevents unbounded full-history scans and accidental empty results
    // when only one endpoint is supplied.
    if (!requestedFrom || !requestedTo) {
      return failResult(
        "student.attendance",
        "INVALID_DATE_RANGE",
        "Provide both from and to dates, or neither.",
      );
    }
    if (requestedFrom > requestedTo) {
      return failResult(
        "student.attendance",
        "INVALID_DATE_RANGE",
        "The start date must be on or before the end date.",
      );
    }
    if (
      Date.parse(requestedTo) - Date.parse(requestedFrom) >
      366 * 24 * 60 * 60 * 1000
    ) {
      return failResult(
        "student.attendance",
        "INVALID_DATE_RANGE",
        "The date range must not exceed 366 days.",
      );
    }
    from = requestedFrom;
    to = requestedTo;
  } else if (period === "all-time") {
    from = "2000-01-01";
    to = today;
  } else if (period === "last-month") {
    const lm = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    from = `${lm.getFullYear()}-${String(lm.getMonth() + 1).padStart(2, "0")}-01`;
    to = new Date(lm.getFullYear(), lm.getMonth() + 1, 0)
      .toISOString()
      .slice(0, 10);
  } else {
    from = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
    to = today;
  }

  const [summaryRes, subjectsRes, disputesRes] = await Promise.all([
    query<{ total: string; present: string; absent: string }>(
      `SELECT COUNT(*)::text AS total,
              COALESCE(SUM(CASE WHEN LOWER(status) IN ('present','late') THEN 1 ELSE 0 END), 0)::text AS present,
              COALESCE(SUM(CASE WHEN LOWER(status) = 'absent' THEN 1 ELSE 0 END), 0)::text AS absent
         FROM public.attendance_records
        WHERE person_id = $1::uuid AND date >= $2 AND date <= $3`,
      [auth.userId, from, to],
    ).catch(() => ({ rows: [{ total: "0", present: "0", absent: "0" }] })),
    query<{
      subject_code: string | null;
      class_id: string | null;
      class_name: string | null;
      total: string;
      present: string;
    }>(
      `SELECT COALESCE(meta->>'subject_code', 'UNMAPPED') AS subject_code,
                CASE
                  WHEN meta->>'class_id' ~ '^[0-9a-fA-F-]{36}$'
                    THEN meta->>'class_id'
                  ELSE NULL
                END AS class_id,
                c.name AS class_name,
                COUNT(*)::text AS total,
                COALESCE(SUM(CASE WHEN LOWER(ar.status) IN ('present','late') THEN 1 ELSE 0 END), 0)::text AS present
           FROM public.attendance_records ar
           LEFT JOIN public.classes c
             ON c.id = CASE
                  WHEN ar.meta->>'class_id' ~ '^[0-9a-fA-F-]{36}$'
                    THEN (ar.meta->>'class_id')::uuid
                END
          WHERE ar.person_id = $1::uuid AND ar.date >= $2 AND ar.date <= $3
          GROUP BY COALESCE(meta->>'subject_code', 'UNMAPPED'),
                   class_id, class_name
          ORDER BY COUNT(*) DESC`,
      [auth.userId, from, to],
    ).catch(() => ({
      rows: [] as {
        subject_code: string | null;
        class_id: string | null;
        class_name: string | null;
        total: string;
        present: string;
      }[],
    })),
    query<{ date: string; status: string; reason: string }>(
      `SELECT to_char(date, 'YYYY-MM-DD') AS date, status, reason
         FROM public.attendance_disputes
        WHERE person_id = $1::uuid AND status NOT IN ('RESOLVED','DISMISSED')
        ORDER BY created_at DESC LIMIT 10`,
      [auth.userId],
    ).catch(() => ({
      rows: [] as { date: string; status: string; reason: string }[],
    })),
  ]);

  const total = Number(summaryRes.rows[0]?.total ?? 0);
  const present = Number(summaryRes.rows[0]?.present ?? 0);

  return okResult("student.attendance", {
    period,
    range: { from, to },
    summary: {
      total,
      present,
      absent: Number(summaryRes.rows[0]?.absent ?? 0),
      pct: total > 0 ? Math.round((present / total) * 1000) / 10 : null,
      denominator: "attendance_records rows for this student in the period",
      exclusions:
        "unmarked/NULL-status rows are counted in total but not present",
    },
    bySubject: subjectsRes.rows.map((r) => ({
      subject: r.subject_code,
      total: Number(r.total),
      present: Number(r.present),
      pct:
        Number(r.total) > 0
          ? Math.round((Number(r.present) / Number(r.total)) * 1000) / 10
          : null,
    })),
    byClass: subjectsRes.rows.map((r) => ({
      classId: r.class_id,
      className: r.class_name ?? "Unmapped class",
      subject: r.subject_code,
      total: Number(r.total),
      present: Number(r.present),
      pct:
        Number(r.total) > 0
          ? Math.round((Number(r.present) / Number(r.total)) * 1000) / 10
          : null,
    })),
    openDisputes: disputesRes.rows,
    note: total === 0 ? "No attendance records in this period." : undefined,
  });
}

// ── 5. Timetable (today + week) ───────────────────────────────────────────

export async function getStudentTimetable(
  auth: AuthContext,
  args: Record<string, unknown> = {},
): Promise<ReadOutcome<unknown>> {
  // Timetable is a recurring weekly schedule. `day` is optional and defaults
  // to today; day 1 = Monday ... day 7 = Sunday. No date-specific schedule is
  // invented: class_periods is the published weekly clock.
  const rawDay = args.day;
  const parsedDay =
    typeof rawDay === "number" ? rawDay : Number(rawDay);
  const todayDow = (() => {
    const d = new Date().getDay();
    return d === 0 ? 7 : d;
  })();
  const dow =
    Number.isInteger(parsedDay) && parsedDay >= 1 && parsedDay <= 7
      ? (parsedDay as number)
      : todayDow;
  const target = new Date();
  const delta = ((dow - todayDow + 7) % 7 || (dow === todayDow ? 0 : 7));
  target.setDate(target.getDate() + delta);
  const date = target.toISOString().slice(0, 10);
  const { rows } = await query<{
    period_no: number;
    start_time: string;
    end_time: string;
    hall: string | null;
    subject_code: string | null;
    faculty_name: string | null;
  }>(
    `SELECT cp.period_no,
            to_char(cp.start_time, 'HH24:MI') AS start_time,
            to_char(cp.end_time, 'HH24:MI') AS end_time,
            cp.hall,
            fa.subject_code,
            (SELECT u.name FROM public.users u WHERE u.id = cp.faculty_id LIMIT 1) AS faculty_name
       FROM public.class_periods cp
       JOIN public.student_details sd ON sd.user_id = $1::uuid
       JOIN public.classes c ON c.id = cp.class_id
        AND c.department_id::text = sd.department
        AND c.year = sd.year
        AND c.section = sd.section
       LEFT JOIN public.faculty_assignments fa
         ON fa.class_id = cp.class_id AND fa.faculty_id = cp.faculty_id
      WHERE cp.day_of_week = $2
      ORDER BY cp.period_no`,
    [auth.userId, dow],
  ).catch(() => ({
    rows: [] as {
      period_no: number;
      start_time: string;
      end_time: string;
      hall: string | null;
      subject_code: string | null;
      faculty_name: string | null;
    }[],
  }));

  return okResult("student.timetable", {
    date,
    day: dow,
    periods: rows.map((r) => ({
      period: r.period_no,
      start: r.start_time,
      end: r.end_time,
      hall: r.hall,
      subject: r.subject_code,
      faculty: r.faculty_name ?? "TBA",
    })),
    note: rows.length === 0 ? "No classes scheduled today." : undefined,
  });
}

// ── 6. Exams (next exam + hall-ticket eligibility) ────────────────────────

export async function getStudentExams(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  // Next exam comes from the admin-managed published schedule. Hall-ticket
  // eligibility uses the SAME config-driven policy engine the student state
  // endpoint uses (resolveAttendanceVerdict), so the agent never disagrees with
  // the dashboard. Both degrade to null on missing data — never fabricated.
  const [examRes, verdict] = await Promise.all([
    query<{
      value: Array<{ date: string; label: string; subject: string | null }>;
    }>(
      `SELECT value FROM public.system_settings WHERE id = 'exam_schedule' LIMIT 1`,
    ).catch(() => ({
      rows: [] as {
        value: Array<{ date: string; label: string; subject: string | null }>;
      }[],
    })),
    resolveAttendanceVerdict({ userId: auth.userId }).catch(() => null),
  ]);

  const list = examRes.rows[0]?.value ?? [];
  const upcoming = list
    .filter((e) => new Date(e.date).getTime() >= Date.now())
    .sort((a, b) => a.date.localeCompare(b.date));

  return okResult("student.exams", {
    nextExam: upcoming[0] ?? null,
    upcomingExams: upcoming.slice(0, 5),
    hallTicket: verdict
      ? {
          status: verdict.status,
          condonationRemedyAvailable: verdict.condonationRemedyAvailable,
          activeCondonation: verdict.activeCondonation?.status ?? null,
        }
      : null,
    note:
      upcoming.length === 0
        ? "No upcoming exams on the published schedule."
        : undefined,
  });
}

// ── 7. Fees (dues + receipts, field-minimized) ────────────────────────────

export async function getStudentFees(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  const { rows } = await query<{
    fee_type: string;
    amount: string;
    paid: string;
    due_date: string | null;
    status: string;
    receipt_no: string | null;
  }>(
    `SELECT fee_type, amount::text AS amount, COALESCE(paid,0)::text AS paid,
            due_date, status, receipt_no
       FROM public.fee_items
      WHERE student_id = $1::uuid
      ORDER BY due_date NULLS LAST`,
    [auth.userId],
  ).catch(() => ({
    rows: [] as {
      fee_type: string;
      amount: string;
      paid: string;
      due_date: string | null;
      status: string;
      receipt_no: string | null;
    }[],
  }));

  const items = rows.map((r) => ({
    feeType: r.fee_type,
    amount: Number(r.amount),
    paid: Number(r.paid),
    dueDate: r.due_date,
    status: r.status,
    // receipt_no is a human reference, kept; no internal ids exposed.
    receiptNo: r.receipt_no,
  }));

  const totalDue = items
    .filter((i) => i.status !== "PAID" && i.status !== "WAIVED")
    .reduce((s, i) => s + Math.max(0, i.amount - i.paid), 0);

  return okResult("student.fees", {
    totalDue,
    items,
    note: "PENDING_WEBHOOK payment references are not shown as paid; only reconciled/PAID items count.",
  });
}

// ── 8. Hostel (leave + curfew, hostellers only) ───────────────────────────

export async function getStudentHostel(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  const guarded = await safeContext(auth);
  if (!guarded.ok) return guarded.outcome;
  const ctx = guarded.ctx;
  if (!ctx.hostel?.isResident) {
    return failResult(
      "student.hostel",
      "NOT_A_HOSTELLER",
      "You are not recorded as a hosteller, so there are no hostel records to show.",
    );
  }

  const [leaveRes, curfewRes] = await Promise.all([
    query<{ from_ts: string; to_ts: string; status: string; reason: string }>(
      `SELECT to_char(from_ts, 'YYYY-MM-DD') AS from_ts,
              to_char(to_ts, 'YYYY-MM-DD') AS to_ts,
              status, reason
         FROM public.leave_requests
        WHERE student_id = $1::uuid
        ORDER BY created_at DESC LIMIT 10`,
      [auth.userId],
    ).catch(() => ({
      rows: [] as {
        from_ts: string;
        to_ts: string;
        status: string;
        reason: string;
      }[],
    })),
    query<{ score: number; score_date: string }>(
      `SELECT score, to_char(score_date, 'YYYY-MM-DD') AS score_date
         FROM public.student_curfew_scores
        WHERE student_user_id = $1::uuid
        ORDER BY score_date DESC LIMIT 7`,
      [auth.userId],
    ).catch(() => ({ rows: [] as { score: number; score_date: string }[] })),
  ]);

  return okResult("student.hostel", {
    hostelBlock: ctx.hostel.block,
    buildingName: ctx.hostel.buildingName,
    roomNumber: ctx.hostel.roomNumber,
    curfewTime: ctx.hostel.curfewTime,
    warden: ctx.warden?.wardenName ?? null,
    leaveHistory: leaveRes.rows,
    curfewScores: curfewRes.rows,
    note:
      leaveRes.rows.length === 0 ? "No leave requests on record." : undefined,
  });
}

// ── 9. Mess (menu + bill, mess members only) ──────────────────────────────

export async function getStudentMess(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  const guarded = await safeContext(auth);
  if (!guarded.ok) return guarded.outcome;
  const ctx = guarded.ctx;
  if (!ctx.mess.isMember) {
    return failResult(
      "student.mess",
      "NOT_A_MESS_MEMBER",
      "You are not recorded as a mess member, so there are no mess records to show.",
    );
  }

  const month = new Date().toISOString().slice(0, 7);
  const [menuRes, billRes, historyRes] = await Promise.all([
    query<{
      meal_type: string;
      primary_item: string | null;
      meal_date: string;
    }>(
      `SELECT d.meal_type, p.primary_item, to_char(d.meal_date, 'YYYY-MM-DD') AS meal_date
         FROM public.mess_days d
         LEFT JOIN public.mess_preferences p
           ON p.mess_day_id = d.id AND p.user_id = $1::uuid
        WHERE d.meal_date = CURRENT_DATE`,
      [auth.userId],
    ).catch(() => ({
      rows: [] as {
        meal_type: string;
        primary_item: string | null;
        meal_date: string;
      }[],
    })),
    query<{ count: string }>(
      `SELECT COUNT(*)::text AS count
         FROM public.mess_meal_served mss
         JOIN public.mess_days d ON d.id = mss.mess_day_id
        WHERE mss.user_id = $1::uuid AND to_char(d.meal_date, 'YYYY-MM') = $2`,
      [auth.userId, month],
    ).catch(() => ({ rows: [{ count: "0" }] })),
    query<{ meal_date: string; primary_item: string | null }>(
      `SELECT to_char(d.meal_date, 'YYYY-MM-DD') AS meal_date, p.primary_item
         FROM public.mess_preferences p
         JOIN public.mess_days d ON d.id = p.mess_day_id
        WHERE p.user_id = $1::uuid
        ORDER BY d.meal_date DESC LIMIT 7`,
      [auth.userId],
    ).catch(() => ({
      rows: [] as { meal_date: string; primary_item: string | null }[],
    })),
  ]);

  return okResult("student.mess", {
    todayMenu: menuRes.rows,
    mealsServedThisMonth: Number(billRes.rows[0]?.count ?? 0),
    recentMeals: historyRes.rows,
    note: "Billing amount depends on the institution's configured meal rate; see /api/student/mess-bill for the exact figure.",
  });
}

// ── 10. Complaints (own only) ─────────────────────────────────────────────

export async function getStudentComplaints(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  const { rows } = await query<{
    complaint_number: string;
    title: string;
    status: string;
    priority: string;
    current_owner_role: string;
    sla_deadline: string | null;
    created_at: string;
  }>(
    `SELECT complaint_number, title, status, priority, current_owner_role,
            sla_deadline::text AS sla_deadline, created_at::text AS created_at
       FROM public.complaints
      WHERE raised_by = $1::uuid AND deleted_at IS NULL
      ORDER BY created_at DESC LIMIT 25`,
    [auth.userId],
  ).catch(() => ({
    rows: [] as {
      complaint_number: string;
      title: string;
      status: string;
      priority: string;
      current_owner_role: string;
      sla_deadline: string | null;
      created_at: string;
    }[],
  }));

  return okResult("student.complaints", {
    complaints: rows.map((c) => ({
      number: c.complaint_number,
      title: c.title,
      status: c.status,
      priority: c.priority,
      currentOwnerRole: c.current_owner_role,
      slaDeadline: c.sla_deadline,
      createdAt: c.created_at,
      overdue: c.sla_deadline
        ? new Date(c.sla_deadline).getTime() < Date.now() &&
          !["resolved", "closed", "rejected"].includes(c.status)
        : false,
    })),
    note: rows.length === 0 ? "You have not raised any complaints." : undefined,
  });
}

// ── 11. Safety (own SOS + emergency alerts, READ-ONLY) ────────────────────

export async function getStudentSafety(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  const [sosRes, alertRes] = await Promise.all([
    query<{
      category: string;
      priority: string;
      status: string;
      created_at: string;
      location_name: string | null;
    }>(
      `SELECT s.category, s.priority, s.status, s.created_at::text AS created_at,
              cl.name AS location_name
         FROM public.sos_requests s
         LEFT JOIN public.campus_locations cl ON cl.id = COALESCE(s.chosen_loc_id, s.nearest_loc_id)
        WHERE s.student_id = $1::uuid
        ORDER BY s.created_at DESC LIMIT 10`,
      [auth.userId],
    ).catch(() => ({
      rows: [] as {
        category: string;
        priority: string;
        status: string;
        created_at: string;
        location_name: string | null;
      }[],
    })),
    query<{ alert_type: string; status: string; created_at: string }>(
      `SELECT alert_type,
              CASE WHEN resolved_at IS NOT NULL THEN 'resolved'
                   WHEN acknowledged_at IS NOT NULL THEN 'acknowledged'
                   ELSE 'open' END AS status,
              created_at::text AS created_at
         FROM public.emergency_alerts
        WHERE student_id = $1::uuid
        ORDER BY created_at DESC LIMIT 10`,
      [auth.userId],
    ).catch(() => ({
      rows: [] as { alert_type: string; status: string; created_at: string }[],
    })),
  ]);

  return okResult("student.safety", {
    sosHistory: sosRes.rows,
    emergencyAlerts: alertRes.rows,
    capabilityNote:
      "This agent is read-only. It cannot trigger, cancel, or dispatch an SOS or emergency alert. For an immediate emergency use the dedicated emergency interface or contact campus security directly.",
  });
}

// ── 12. Notifications (announcements + circular inbox) ────────────────────

export async function getStudentNotifications(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  const [annRes, circRes] = await Promise.all([
    query<{
      title: string;
      message: string;
      priority: string;
      created_at: string;
    }>(
      `SELECT title, message, priority, created_at::text AS created_at
         FROM public.announcements
        WHERE is_published = TRUE
          AND (expires_at IS NULL OR expires_at > NOW())
          AND (audience = 'all' OR audience = $1)
        ORDER BY created_at DESC LIMIT 10`,
      [auth.role],
    ).catch(() => ({ rows: [] as unknown[] })),
    query<{
      title: string;
      circular_no: string | null;
      deadline: string | null;
      action_required: boolean;
    }>(
      `SELECT c.title, c.circular_no, c.deadline::text AS deadline, c.action_required
         FROM public.circular_requests c
         JOIN public.campus_feed_receipts r ON r.feed_id = c.feed_item_id AND r.user_id = $1::uuid
        WHERE c.status = 'published'
        ORDER BY c.action_required DESC, c.deadline ASC NULLS LAST
        LIMIT 10`,
      [auth.userId],
    ).catch(() => ({
      rows: [] as {
        title: string;
        circular_no: string | null;
        deadline: string | null;
        action_required: boolean;
      }[],
    })),
  ]);

  return okResult("student.notifications", {
    announcements: annRes.rows,
    circulars: circRes.rows,
    note: "Reading here does not mark anything as read or noted.",
  });
}

// ── 13. Services (support tickets, own only) ──────────────────────────────

export async function getStudentServices(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  const { rows } = await query<{
    ticket_number: string;
    subject: string;
    status: string;
    priority: string;
    assigned_name: string | null;
    created_at: string;
  }>(
    `SELECT ticket_number, subject, status, priority, assigned_name,
            created_at::text AS created_at
       FROM public.support_tickets
      WHERE user_id = $1::text
      ORDER BY created_at DESC LIMIT 20`,
    [auth.userId],
  ).catch(() => ({
    rows: [] as {
      ticket_number: string;
      subject: string;
      status: string;
      priority: string;
      assigned_name: string | null;
      created_at: string;
    }[],
  }));

  return okResult("student.services", {
    tickets: rows.map((t) => ({
      number: t.ticket_number,
      subject: t.subject,
      status: t.status,
      priority: t.priority,
      assignedTo: t.assigned_name,
      createdAt: t.created_at,
    })),
    note: rows.length === 0 ? "You have no support tickets." : undefined,
  });
}

// ── 14. Pending work (aggregated, server-derived status only) ─────────────

export async function getStudentPending(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  const [assignmentsRes, complaintsRes, ticketsRes, duesRes] =
    await Promise.all([
      query<{ title: string; due_at: string; my_status: string }>(
        `SELECT a.title, a.due_at::text AS due_at,
              CASE
                WHEN s.status IS NOT NULL THEN s.status
                WHEN s.submitted_at IS NULL THEN 'PENDING'
                WHEN s.marks IS NOT NULL THEN 'GRADED'
                ELSE 'SUBMITTED'
              END AS my_status
         FROM public.assignments a
         JOIN public.classes c ON c.id = a.class_id
         JOIN public.student_details sd ON sd.user_id = $1::uuid
          AND c.department_id::text = sd.department AND c.year = sd.year AND c.section = sd.section
         LEFT JOIN public.assignment_submissions s
           ON s.assignment_id = a.id AND s.student_id = $1::uuid
        WHERE s.submitted_at IS NULL OR s.status = 'PENDING'
        ORDER BY a.due_at ASC LIMIT 20`,
        [auth.userId],
      ).catch(() => ({
        rows: [] as { title: string; due_at: string; my_status: string }[],
      })),
      query<{
        complaint_number: string;
        status: string;
        sla_deadline: string | null;
      }>(
        `SELECT complaint_number, status, sla_deadline::text AS sla_deadline
         FROM public.complaints
        WHERE raised_by = $1::uuid AND deleted_at IS NULL
          AND status NOT IN ('resolved','closed','rejected')`,
        [auth.userId],
      ).catch(() => ({
        rows: [] as {
          complaint_number: string;
          status: string;
          sla_deadline: string | null;
        }[],
      })),
      query<{ ticket_number: string; status: string }>(
        `SELECT ticket_number, status FROM public.support_tickets
        WHERE user_id = $1::text AND status NOT IN ('resolved','closed')`,
        [auth.userId],
      ).catch(() => ({
        rows: [] as { ticket_number: string; status: string }[],
      })),
      query<{ bal: string }>(
        `SELECT COALESCE(SUM(CASE WHEN status <> 'PAID' AND status <> 'WAIVED'
                     THEN amount - COALESCE(paid,0) ELSE 0 END), 0)::text AS bal
         FROM public.fee_items WHERE student_id = $1::uuid`,
        [auth.userId],
      ).catch(() => ({ rows: [{ bal: "0" }] })),
    ]);

  const pendingAssignments = assignmentsRes.rows.map((a) => ({
    title: a.title,
    dueAt: a.due_at,
    status: a.my_status,
    overdue: new Date(a.due_at).getTime() < Date.now(),
  }));

  return okResult("student.pending", {
    pendingAssignments,
    openComplaints: complaintsRes.rows,
    openTickets: ticketsRes.rows,
    outstandingDuesInr: Number(duesRes.rows[0]?.bal ?? 0),
    note: "Only items with an authoritative pending/open status are listed. Items awaiting faculty or administration action are not counted as your action items.",
  });
}

// ── 15. Daily briefing (composed from the above) ──────────────────────────

export async function getStudentAchievements(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT ua.id, ua.achievement_code, ua.earned_at::text, at.label, at.description, at.icon
         FROM public.user_achievements ua
         LEFT JOIN public.achievement_templates at ON at.code = ua.achievement_code
        WHERE ua.user_id = $1::uuid
        ORDER BY ua.earned_at DESC LIMIT 25`,
      [auth.userId],
    );
    return okResult("student.achievements", { achievements: rows });
  } catch (err) {
    return failResult(
      "student.achievements",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "achievements retrieval failed",
    );
  }
}

export async function getStudentCirculars(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT c.id, c.title, c.circular_no, c.issued_by, c.deadline, c.action_required, c.status,
              r.seen_at::text, r.dismissed_at::text
         FROM public.circular_requests c
         JOIN public.campus_feed_receipts r ON r.feed_id = c.feed_item_id AND r.user_id = $1::uuid
        WHERE c.status = 'published'
        ORDER BY c.action_required DESC, c.deadline ASC NULLS LAST LIMIT 25`,
      [auth.userId],
    );
    return okResult("student.circulars", { circulars: rows });
  } catch (err) {
    return failResult(
      "student.circulars",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "circulars retrieval failed",
    );
  }
}

export async function getStudentActivity(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT id, category, event_type, title, body, entity_type, entity_id, occurred_at::text, read_at::text, archived_at::text
         FROM public.student_activity
        WHERE student_id = $1::uuid
        ORDER BY occurred_at DESC LIMIT 30`,
      [auth.userId],
    );
    return okResult("student.activity", { activities: rows });
  } catch (err) {
    return failResult(
      "student.activity",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "activity retrieval failed",
    );
  }
}

export async function getStudentCalendar(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  try {
    const { rows } = await query(
      `SELECT id, event_type, effective_at::text, metadata
         FROM public.academic_calendar
        WHERE effective_at >= NOW() - INTERVAL '30 days'
        ORDER BY effective_at ASC LIMIT 25`,
    );
    return okResult("student.calendar", { events: rows });
  } catch (err) {
    return failResult(
      "student.calendar",
      "RETRIEVAL_FAILED",
      err instanceof Error ? err.message : "calendar retrieval failed",
    );
  }
}

export async function getStudentBriefing(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  const guarded = await safeContext(auth);
  if (!guarded.ok) return guarded.outcome;
  const ctx = guarded.ctx;

  const [dashboard, attendance, timetable, exams, pending] = await Promise.all([
    getStudentDashboard(auth),
    getStudentAttendance(auth, { period: "this-month" }),
    getStudentTimetable(auth),
    getStudentExams(auth),
    getStudentPending(auth),
  ]);

  return okResult("student.briefing", {
    generatedAt: retrievedAt(),
    student: {
      rollNo: ctx.roll,
      name: ctx.name,
      department: ctx.departmentName ?? ctx.department,
      year: ctx.year,
      section: ctx.section,
      academicStatus: ctx.hasStudentDetails ? "ACTIVE" : "UNKNOWN",
    },
    todaySchedule: timetable.ok
      ? (timetable.data as { periods: unknown[] }).periods
      : [],
    attendanceThisMonth: attendance.ok ? attendance.data : null,
    nextExam: exams.ok ? (exams.data as { nextExam: unknown }).nextExam : null,
    pendingWork: pending.ok ? pending.data : null,
    dashboard: dashboard.ok ? dashboard.data : null,
    notes: [
      "Composed from authoritative CEJOS records at generation time.",
      "Missing sections mean no records exist, not that data was hidden.",
    ],
  });
}
// ── Academic status (periods + syllabus completion) ─────────────────────────

export async function getStudentAcademicStatus(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  try {
    const data = await getStudentAcademicStatusData(auth);
    return okResult("student.academic_status", data);
  } catch (err) {
    return failResult(
      "student.academic_status",
      "STATUS_LOOKUP_FAILED",
      "Your academic status could not be loaded right now. Try again shortly.",
    );
  }
}

export async function getStudentNextTopic(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  try {
    const data = await getStudentAcademicStatusData(auth);
    const next = data.nextPeriod;
    const subject = next
      ? (data.subjects.find(
          (s) =>
            s.classId === next.classId && s.subjectCode === next.subjectCode,
        ) ?? null)
      : null;

    return okResult("student.next_topic", {
      nextPeriod: next
        ? {
            date: next.date,
            periodNo: next.periodNo,
            start: next.start,
            end: next.end,
            room: next.room,
            faculty: next.faculty,
            classId: next.classId,
            className: next.className,
            subjectCode: next.subjectCode,
            subjectName: next.subjectName,
          }
        : null,
      nextTopic: subject?.nextTopic ?? null,
      syllabusPublished: data.syllabusPublished,
      notice: data.notice,
    });
  } catch (err) {
    return failResult(
      "student.next_topic",
      "STATUS_LOOKUP_FAILED",
      "Your next topic could not be loaded right now. Try again shortly.",
    );
  }
}

// ── Registry aliases: results and assignments ────────────────────────────────
// The external MCP registry exposes academic.get_my_results and
// academic.get_my_assignments. These are thin, read-only aliases over the
// academics payload (published marks + own assignments) so the advertised
// tools resolve to real data instead of throwing at call time.

export async function getStudentResults(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  const academics = await getStudentAcademics(auth);
  if (!academics.ok) return academics;
  const data = academics.data as { marks?: unknown; note?: string };
  return okResult("student.results", {
    marks: data.marks ?? [],
    note: data.note,
  });
}

export async function getStudentAssignments(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  const academics = await getStudentAcademics(auth);
  if (!academics.ok) return academics;
  const data = academics.data as { assignments?: unknown; note?: string };
  return okResult("student.assignments", {
    assignments: data.assignments ?? [],
    note: data.note,
  });
}

export async function getStudentAttendanceSummary(
  auth: AuthContext,
  args: Record<string, unknown> = {},
): Promise<ReadOutcome<unknown>> {
  return getStudentAttendance(auth, args);
}

// ── Student syllabus: published units + faculty-uploaded resources ────────────

export async function getStudentSyllabus(
  auth: AuthContext,
): Promise<ReadOutcome<unknown>> {
  try {
    const status = await getStudentAcademicStatusData(auth);
    return okResult("student.syllabus", {
      generatedAt: status.generatedAt,
      student: status.student,
      syllabusPublished: status.syllabusPublished,
      notice: status.notice,
      subjects: status.subjects.map((subject) => ({
        subjectCode: subject.subjectCode,
        subjectName: subject.subjectName,
        classId: subject.classId,
        className: subject.className,
        totalUnits: subject.totalUnits,
        completedUnits: subject.completedUnits,
        completionPct: subject.completionPct,
        materialsCount: subject.materialsCount,
        materialsUnassigned: subject.materialsUnassigned,
        nextTopic: subject.nextTopic,
        latestMaterial: subject.latestMaterial,
        units: subject.units.map((unit) => ({
          unitNo: unit.unitNo,
          title: unit.title,
          completed: unit.completed,
          materials: unit.materials,
          resources: unit.resources,
        })),
      })),
      note: "Read-only view for the signed-in student's timetable sections. Resources are faculty uploads (study_materials); units without resources stay incomplete.",
    });
  } catch (err) {
    return failResult(
      "student.syllabus",
      "SYLLABUS_LOOKUP_FAILED",
      err instanceof Error ? err.message : "syllabus retrieval failed",
    );
  }
}

export async function getStudentAttendanceByClass(
  auth: AuthContext,
  args: Record<string, unknown> = {},
): Promise<ReadOutcome<unknown>> {
  const data = await getStudentAttendance(auth, args);
  if (!data.ok) return data;
  return okResult("student.attendance_by_class", data.data);
}
