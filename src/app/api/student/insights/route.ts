/**
 * GET /api/student/insights
 *
 * Academic Command Center aggregate. One authenticated call returns the
 * student's own, real academic signals:
 *
 *   • attendance  — all-time totals, 180-day daily log, six-month trend,
 *                   weekday pattern, present streak, today's timetable
 *   • marks       — published-only subject averages, exam-type mix, term trend
 *   • deadlines   — assignments, fee due dates, exams, library returns and the
 *                   active gate pass, normalised into one priority list
 *   • money       — fee breakdown by component (no fabricated "aid")
 *   • extras      — achievements, library exposure, next exam
 *
 * Privacy: every query is scoped to the authenticated student. Nothing here
 * exposes another student's record, GPS, or reader state.
 *
 * Null-tolerance: every loader degrades to an empty/neutral value instead of
 * failing the whole dashboard. A missing optional table (e.g. achievements on
 * a pre-migration DB) must not 500 the page.
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { getIstDateString } from "@/server/policy/dates";
import type { AuthContext } from "@/lib/authContext";

const PRESENT = new Set(["PRESENT", "IN", "P", "PRESENT "]);
const ABSENT = new Set(["ABSENT", "OUT", "A"]);

function normalizeStatus(raw: string | null | undefined): "present" | "absent" | "unmarked" {
  const s = (raw ?? "").trim().toUpperCase();
  if (PRESENT.has(s)) return "present";
  if (ABSENT.has(s)) return "absent";
  return "unmarked";
}

function dayDiff(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const target = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  const a = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate());
  const b = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((a - b) / 86_400_000);
}

async function safe<T>(label: string, fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    console.warn(`[student/insights] ${label} unavailable:`, err instanceof Error ? err.message : err);
    return fallback;
  }
}

interface AttendanceRow {
  date: string;
  status: string | null;
}

interface MarkRow {
  subject_code: string | null;
  exam_type: string;
  academic_year: number;
  term: string | null;
  max_marks: number;
  score: number | null;
  published_at: string | null;
}

interface FeeRow {
  fee_type: string;
  amount: number;
  paid: number;
  due: number;
}

interface AssignmentRow {
  id: string;
  title: string;
  due_at: string;
  subject: string | null;
  status: string | null;
  submitted_at: string | null;
  grade: number | null;
}

interface Deadline {
  id: string;
  kind: "assignment" | "fee" | "exam" | "pass" | "library";
  title: string;
  detail: string;
  dueAt: string;
  daysLeft: number | null;
  status: string;
  priority: "high" | "medium" | "low";
  href: string;
}

function priorityFor(days: number | null): Deadline["priority"] {
  if (days === null) return "medium";
  if (days <= 3) return "high";
  if (days <= 10) return "medium";
  return "low";
}

async function implGet(_req: NextRequest, { auth }: { auth: AuthContext }) {
  const userId = auth.userId;

  // ── Identity + class context ──────────────────────────────────────────
  const identity = await safe(
    "identity",
    async () => {
      const r = await query<{
        roll: string | null;
        student_name: string | null;
        department: string | null;
        branch: string | null;
        section: string | null;
        year: number | null;
        hostel_block: string | null;
        regulation: string | null;
        academic_status: string | null;
      }>(
        `SELECT sd.roll, sd.student_name, sd.department, sd.branch, sd.section,
                sd.year, sd.hostel_block, sd.regulation, sd.academic_status
           FROM public.student_details sd
          WHERE sd.user_id = $1
          LIMIT 1`,
        [userId],
      );
      return r.rows[0] ?? null;
    },
    null,
  );

  const classIds = await safe(
    "classes",
    async () => {
      const r = await query<{ class_id: string }>(
        `SELECT DISTINCT c.id::text AS class_id
           FROM public.student_details sd
           JOIN public.classes c
             ON (c.department_id = sd.department OR c.department_id = sd.branch)
            AND c.year = sd.year
            AND c.section = sd.section
          WHERE sd.user_id = $1`,
        [userId],
      );
      return r.rows.map((row) => row.class_id);
    },
    [] as string[],
  );

  // ── Attendance ────────────────────────────────────────────────────────
  const attendanceTotals = await safe(
    "attendance totals",
    async () => {
      const r = await query<{ total: number; present: number; absent: number }>(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE upper(trim(status)) IN ('PRESENT','IN','P'))::int AS present,
                COUNT(*) FILTER (WHERE upper(trim(status)) IN ('ABSENT','OUT','A'))::int AS absent
           FROM public.attendance_records
          WHERE person_id = $1`,
        [userId],
      );
      return r.rows[0] ?? { total: 0, present: 0, absent: 0 };
    },
    { total: 0, present: 0, absent: 0 },
  );

  const attendanceDaily = await safe(
    "attendance series",
    async () => {
      const r = await query<AttendanceRow>(
        `SELECT to_char(date, 'YYYY-MM-DD') AS date, status
           FROM public.attendance_records
          WHERE person_id = $1
            AND date >= CURRENT_DATE - INTERVAL '180 days'
          ORDER BY date ASC`,
        [userId],
      );
      return r.rows;
    },
    [] as AttendanceRow[],
  );

  const monthly = await safe(
    "attendance months",
    async () => {
      const r = await query<{ month: string; total: number; present: number }>(
        `SELECT to_char(date, 'YYYY-MM') AS month,
                COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE upper(trim(status)) IN ('PRESENT','IN','P'))::int AS present
           FROM public.attendance_records
          WHERE person_id = $1
            AND date >= date_trunc('month', CURRENT_DATE) - INTERVAL '5 months'
          GROUP BY 1
          ORDER BY 1`,
        [userId],
      );
      return r.rows.map((row) => ({
        month: row.month,
        total: row.total,
        present: row.present,
        pct: row.total > 0 ? Math.round((row.present / row.total) * 1000) / 10 : 0,
      }));
    },
    [] as Array<{ month: string; total: number; present: number; pct: number }>,
  );

  const weekday = await safe(
    "attendance weekday",
    async () => {
      const r = await query<{ dow: number; total: number; present: number }>(
        `SELECT EXTRACT(DOW FROM date)::int AS dow,
                COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE upper(trim(status)) IN ('PRESENT','IN','P'))::int AS present
           FROM public.attendance_records
          WHERE person_id = $1
            AND date >= CURRENT_DATE - INTERVAL '90 days'
          GROUP BY 1
          ORDER BY 1`,
        [userId],
      );
      const labels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      return r.rows.map((row) => ({
        dow: row.dow,
        label: labels[row.dow] ?? "—",
        total: row.total,
        present: row.present,
        pct: row.total > 0 ? Math.round((row.present / row.total) * 100) : 0,
      }));
    },
    [] as Array<{ dow: number; label: string; total: number; present: number; pct: number }>,
  );

  // Collapse many records per day into one day state, then derive streaks.
  const byDay = new Map<string, "present" | "absent" | "unmarked">();
  for (const row of attendanceDaily) {
    const next = normalizeStatus(row.status);
    const prev = byDay.get(row.date);
    if (prev === "present" || next === "present") byDay.set(row.date, "present");
    else if (prev === "absent" || next === "absent") byDay.set(row.date, "absent");
    else byDay.set(row.date, "unmarked");
  }
  const orderedDays = Array.from(byDay.entries()).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  let bestStreak = 0;
  let run = 0;
  for (const [, status] of orderedDays) {
    if (status === "present") {
      run += 1;
      bestStreak = Math.max(bestStreak, run);
    } else if (status === "absent") {
      run = 0;
    }
  }
  let currentStreak = 0;
  for (let i = orderedDays.length - 1; i >= 0; i -= 1) {
    const status = orderedDays[i][1];
    if (status === "present") currentStreak += 1;
    else if (status === "absent") break;
    // unmarked days (holidays / no class) are skipped, not treated as a break
  }
  const todayStatus = byDay.get(getIstDateString()) ?? "unmarked";

  // ── Marks (published only, same rule as /api/student/marks) ────────────
  const markRows = await safe(
    "marks",
    async () => {
      const r = await query<MarkRow>(
        `SELECT subject_code, exam_type, academic_year, term,
                max_marks::float8 AS max_marks,
                score::float8 AS score,
                published_at
           FROM public.marks
          WHERE student_id = $1 AND status = 'PUBLISHED'
          ORDER BY academic_year ASC, term NULLS LAST, published_at NULLS LAST`,
        [userId],
      );
      return r.rows;
    },
    [] as MarkRow[],
  );

  const subjectMap = new Map<
    string,
    { code: string; score: number; max: number; assessments: number; latest: string | null; halves: number[][] }
  >();
  const examTypeMap = new Map<string, { score: number; max: number; count: number }>();
  const termMap = new Map<string, { label: string; score: number; max: number; count: number }>();
  let markScore = 0;
  let markMax = 0;

  for (const row of markRows) {
    if (row.score === null || row.max_marks <= 0) continue;
    const code = (row.subject_code ?? "General").trim() || "General";
    markScore += row.score;
    markMax += row.max_marks;

    const subject = subjectMap.get(code) ?? {
      code,
      score: 0,
      max: 0,
      assessments: 0,
      latest: null,
      halves: [[], []],
    };
    subject.score += row.score;
    subject.max += row.max_marks;
    subject.assessments += 1;
    if (row.published_at && (!subject.latest || row.published_at > subject.latest)) {
      subject.latest = row.published_at;
    }
    const half = subject.assessments % 2 === 0 ? 1 : 0;
    subject.halves[half].push((row.score / row.max_marks) * 100);
    subjectMap.set(code, subject);

    const examType = examTypeMap.get(row.exam_type) ?? { score: 0, max: 0, count: 0 };
    examType.score += row.score;
    examType.max += row.max_marks;
    examType.count += 1;
    examTypeMap.set(row.exam_type, examType);

    const termKey = `${row.academic_year}${row.term ? ` · ${row.term}` : ""}`;
    const term = termMap.get(termKey) ?? { label: termKey, score: 0, max: 0, count: 0 };
    term.score += row.score;
    term.max += row.max_marks;
    term.count += 1;
    termMap.set(termKey, term);
  }

  const subjects = Array.from(subjectMap.values()).map((s) => {
    const avg = (values: number[]) =>
      values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null;
    const first = avg(s.halves[0]);
    const second = avg(s.halves[1]);
    const diff = first !== null && second !== null ? second - first : 0;
    return {
      code: s.code,
      averagePct: s.max > 0 ? Math.round((s.score / s.max) * 1000) / 10 : 0,
      assessments: s.assessments,
      latestPublishedAt: s.latest,
      trend: diff > 2 ? ("up" as const) : diff < -2 ? ("down" as const) : ("flat" as const),
    };
  });
  subjects.sort((a, b) => b.averagePct - a.averagePct);

  const byExamType = Array.from(examTypeMap.entries())
    .map(([examType, v]) => ({
      examType,
      averagePct: v.max > 0 ? Math.round((v.score / v.max) * 1000) / 10 : 0,
      count: v.count,
    }))
    .sort((a, b) => b.count - a.count);

  const terms = Array.from(termMap.values())
    .map((t) => ({
      label: t.label,
      averagePct: t.max > 0 ? Math.round((t.score / t.max) * 1000) / 10 : 0,
      count: t.count,
    }))
    .slice(-4);

  // ── Fees ──────────────────────────────────────────────────────────────
  const feeRows = await safe(
    "fees",
    async () => {
      const r = await query<FeeRow>(
        `SELECT fee_type,
                COALESCE(SUM(amount), 0)::float8 AS amount,
                COALESCE(SUM(paid), 0)::float8 AS paid,
                COALESCE(SUM(CASE WHEN status NOT IN ('PAID','WAIVED')
                                  THEN GREATEST(amount - COALESCE(paid, 0), 0)
                                  ELSE 0 END), 0)::float8 AS due
           FROM public.fee_items
          WHERE student_id = $1
          GROUP BY fee_type
          ORDER BY fee_type`,
        [userId],
      );
      return r.rows;
    },
    [] as FeeRow[],
  );

  const fees = {
    totalBilled: feeRows.reduce((sum, row) => sum + row.amount, 0),
    totalPaid: feeRows.reduce((sum, row) => sum + row.paid, 0),
    totalDue: feeRows.reduce((sum, row) => sum + row.due, 0),
    byType: feeRows.map((row) => ({
      feeType: row.fee_type,
      amount: row.amount,
      paid: row.paid,
      due: row.due,
    })),
  };

  const feeDeadlines = await safe(
    "fee deadlines",
    async () => {
      const r = await query<{
        id: string;
        fee_type: string;
        due_amount: number;
        due_date: string;
        status: string;
      }>(
        `SELECT id::text, fee_type,
                (amount - COALESCE(paid, 0))::float8 AS due_amount,
                to_char(due_date, 'YYYY-MM-DD') AS due_date,
                status
           FROM public.fee_items
          WHERE student_id = $1
            AND status NOT IN ('PAID','WAIVED')
            AND due_date IS NOT NULL
            AND due_date <= CURRENT_DATE + INTERVAL '30 days'
          ORDER BY due_date ASC
          LIMIT 6`,
        [userId],
      );
      return r.rows;
    },
    [] as Array<{ id: string; fee_type: string; due_amount: number; due_date: string; status: string }>,
  );

  // ── Assignments due (class-scoped) ────────────────────────────────────
  const assignmentRows = classIds.length
    ? await safe(
        "assignments",
        async () => {
          const r = await query<AssignmentRow>(
            `SELECT a.id::text,
                    a.title,
                    a.due_at::text AS due_at,
                    COALESCE(to_jsonb(a)->>'subject_code', 'General') AS subject,
                    COALESCE(to_jsonb(a)->>'status', 'open') AS status,
                    sub.submitted_at::text AS submitted_at,
                    sub.grade::float8 AS grade
               FROM public.assignments a
               LEFT JOIN LATERAL (
                 SELECT submitted_at, grade
                   FROM public.assignment_submissions
                  WHERE assignment_id = a.id AND student_id = $2
                  LIMIT 1
               ) sub ON TRUE
              WHERE a.class_id = ANY($1::uuid[])
                AND a.due_at >= NOW() - INTERVAL '7 days'
                AND a.due_at <= NOW() + INTERVAL '30 days'
              ORDER BY a.due_at ASC
              LIMIT 12`,
            [classIds, userId],
          );
          return r.rows;
        },
        [] as AssignmentRow[],
      )
    : [];

  // ── Exams (admin-managed system_settings JSONB) ───────────────────────
  const examList = await safe(
    "exam schedule",
    async () => {
      const r = await query<{ value: Array<{ date: string; label: string; subject: string | null }> }>(
        `SELECT value FROM public.system_settings WHERE id = 'exam_schedule' LIMIT 1`,
        [],
      );
      const list = Array.isArray(r.rows[0]?.value) ? r.rows[0].value : [];
      return list
        .filter((exam) => Number.isFinite(new Date(exam.date).getTime()))
        .sort((a, b) => a.date.localeCompare(b.date));
    },
    [] as Array<{ date: string; label: string; subject: string | null }>,
  );
  const upcomingExams = examList.filter((exam) => dayDiff(exam.date) !== null && (dayDiff(exam.date) ?? 0) >= 0);
  const nextExam = upcomingExams[0] ?? null;

  // ── Active gate pass return window ────────────────────────────────────
  const pass = await safe(
    "active pass",
    async () => {
      const r = await query<{ id: string; reason: string; to_datetime: string }>(
        `SELECT id::text, reason, to_datetime::text
           FROM public.location_passes
          WHERE user_id = $1
            AND final_status IN ('APPROVED','APPROVED_ADMIN','APPROVED_PARENT')
            AND to_datetime >= NOW()
          ORDER BY to_datetime ASC
          LIMIT 1`,
        [userId],
      );
      return r.rows[0] ?? null;
    },
    null,
  );

  // ── Library exposure ──────────────────────────────────────────────────
  const libraryItems = await safe(
    "library",
    async () => {
      const r = await query<{ id: string; title: string; due_at: string | null; status: string }>(
        `SELECT li.id::text,
                b.title,
                li.due_at::text,
                li.status
           FROM public.library_issues li
           JOIN public.library_books b ON b.id = li.book_id
          WHERE li.student_id = $1
            AND li.returned_at IS NULL
          ORDER BY li.due_at NULLS LAST
          LIMIT 6`,
        [userId],
      );
      return r.rows;
    },
    [] as Array<{ id: string; title: string; due_at: string | null; status: string }>,
  );
  const overdueBooks = libraryItems.filter((item) => item.due_at && (dayDiff(item.due_at) ?? 0) < 0);

  // ── Achievements ──────────────────────────────────────────────────────
  const achievementRows = await safe(
    "achievements",
    async () => {
      const r = await query<{ achievement_code: string; earned_at: string }>(
        `SELECT achievement_code, to_char(earned_at, 'YYYY-MM-DD"T"HH24:MI:SSOF') AS earned_at
           FROM public.user_achievements
          WHERE user_id = $1
          ORDER BY earned_at DESC
          LIMIT 8`,
        [userId],
      );
      return r.rows;
    },
    [] as Array<{ achievement_code: string; earned_at: string }>,
  );
  const achievementCount = achievementRows.length;

  const achievements = achievementRows.map((row) => ({
    code: row.achievement_code,
    title: row.achievement_code,
    tier: "bronze",
    earnedAt: row.earned_at,
  }));

  if (achievementRows.length > 0) {
    const codes = achievementRows.map((row) => row.achievement_code);
    const templates = await safe(
      "achievement templates",
      async () => {
        const r = await query<{ code: string; title: string; category: string | null }>(
          `SELECT code, title, category
             FROM public.achievement_templates
            WHERE code = ANY($1::text[])`,
          [codes],
        );
        return r.rows;
      },
      [] as Array<{ code: string; title: string; category: string | null }>,
    );
    const byCode = new Map(templates.map((row) => [row.code, row]));
    for (const achievement of achievements) {
      const template = byCode.get(achievement.code);
      if (template) achievement.title = template.title;
    }
  }

  // ── Today's timetable ─────────────────────────────────────────────────
  const dow = new Date().getDay() || 7;
  const periods = classIds.length
    ? await safe(
        "timetable",
        async () => {
          const r = await query<{
            period_no: number;
            start: string;
            end: string;
            hall: string;
            faculty: string;
            subject: string | null;
          }>(
            `SELECT cp.period_no,
                    to_char(cp.start_time, 'HH24:MI') AS start,
                    to_char(cp.end_time, 'HH24:MI') AS end,
                    cp.hall,
                    COALESCE(u.name, 'Faculty TBA') AS faculty,
                    (SELECT fa.subject_code
                       FROM public.faculty_assignments fa
                      WHERE fa.class_id = cp.class_id
                        AND fa.faculty_id = cp.faculty_id
                        AND fa.is_active
                      ORDER BY fa.assigned_at DESC
                      LIMIT 1) AS subject
               FROM public.class_periods cp
               LEFT JOIN public.users u ON u.id = cp.faculty_id
              WHERE cp.class_id = ANY($1::uuid[])
                AND cp.day_of_week = $2
              ORDER BY cp.start_time`,
            [classIds, dow],
          );
          return r.rows;
        },
        [] as Array<{ period_no: number; start: string; end: string; hall: string; faculty: string; subject: string | null }>,
      )
    : [];

  const flexibleToday = classIds.length
    ? await safe(
        "flexible timetable",
        async () => {
          const r = await query<{ type: string; start: string; end: string; hall: string }>(
            `SELECT cf.type,
                    to_char(cf.start_time, 'HH24:MI') AS start,
                    to_char(cf.end_time, 'HH24:MI') AS end,
                    cf.hall
               FROM public.class_flexible cf
              WHERE cf.class_id = ANY($1::uuid[])
                AND cf.session_date = CURRENT_DATE
                AND cf.approval_state IN ('auto_approved','approved')
              ORDER BY cf.start_time`,
            [classIds],
          );
          return r.rows;
        },
        [] as Array<{ type: string; start: string; end: string; hall: string }>,
      )
    : [];

  // ── Deadline list ─────────────────────────────────────────────────────
  const deadlines: Deadline[] = [];

  for (const assignment of assignmentRows) {
    const days = dayDiff(assignment.due_at);
    const submitted = Boolean(assignment.submitted_at);
    deadlines.push({
      id: `assignment-${assignment.id}`,
      kind: "assignment",
      title: assignment.title,
      detail: `${assignment.subject ?? "General"}${assignment.status ? ` · ${assignment.status}` : ""}`,
      dueAt: assignment.due_at,
      daysLeft: days,
      status: submitted ? (assignment.grade != null ? "Graded" : "Submitted") : "Pending",
      priority: submitted ? "low" : priorityFor(days),
      href: "/student/assignments",
    });
  }

  for (const fee of feeDeadlines) {
    deadlines.push({
      id: `fee-${fee.id}`,
      kind: "fee",
      title: `${fee.fee_type.replace(/_/g, " ")} fee`,
      detail: `₹${Math.round(fee.due_amount).toLocaleString("en-IN")} outstanding`,
      dueAt: fee.due_date,
      daysLeft: dayDiff(fee.due_date),
      status: fee.status,
      priority: priorityFor(dayDiff(fee.due_date)),
      href: "/student/fees",
    });
  }

  for (const exam of upcomingExams.slice(0, 2)) {
    deadlines.push({
      id: `exam-${exam.date}-${exam.label}`,
      kind: "exam",
      title: exam.label,
      detail: exam.subject ?? "Exam",
      dueAt: exam.date,
      daysLeft: dayDiff(exam.date),
      status: "Scheduled",
      priority: priorityFor(dayDiff(exam.date)),
      href: "/student/exams",
    });
  }

  for (const book of libraryItems) {
    if (!book.due_at) continue;
    const days = dayDiff(book.due_at);
    deadlines.push({
      id: `library-${book.id}`,
      kind: "library",
      title: book.title,
      detail: "Library return",
      dueAt: book.due_at,
      daysLeft: days,
      status: days !== null && days < 0 ? "Overdue" : "Issued",
      priority: priorityFor(days),
      href: "/student/library",
    });
  }

  if (pass) {
    deadlines.push({
      id: `pass-${pass.id}`,
      kind: "pass",
      title: pass.reason || "Gate pass",
      detail: "Return before the gate window closes",
      dueAt: pass.to_datetime,
      daysLeft: dayDiff(pass.to_datetime),
      status: "Active",
      priority: "high",
      href: "/student/passes",
    });
  }

  deadlines.sort((a, b) => {
    const aDue = new Date(a.dueAt).getTime();
    const bDue = new Date(b.dueAt).getTime();
    return aDue - bDue;
  });

  const attendancePct =
    attendanceTotals.total > 0
      ? Math.round((attendanceTotals.present / attendanceTotals.total) * 1000) / 10
      : null;

  return ok({
    generatedAt: new Date().toISOString(),
    identity: {
      name: identity?.student_name ?? "Student",
      rollNo: identity?.roll ?? null,
      branch: identity?.branch ?? identity?.department ?? null,
      section: identity?.section ?? null,
      semester: identity?.year ?? null,
      regulation: identity?.regulation ?? null,
      hostelBlock: identity?.hostel_block ?? null,
      isResidential: Boolean(identity?.hostel_block && identity.hostel_block.trim() !== ""),
    },
    academic: {
      attendancePct,
      attendedClasses: attendanceTotals.present,
      totalClasses: attendanceTotals.total,
      duesBalanceInr: fees.totalDue,
      disciplinaryClearance:
        identity?.academic_status == null ? null : identity.academic_status === "ACTIVE",
    },
    attendance: {
      overall: {
        present: attendanceTotals.present,
        absent: attendanceTotals.absent,
        total: attendanceTotals.total,
        pct: attendancePct,
      },
      daily: Array.from(byDay.entries()).map(([date, status]) => ({ date, status })),
      monthly,
      weekday,
      streaks: { current: currentStreak, best: bestStreak },
      todayStatus,
      timetable: { periods, flexibleToday },
    },
    marks: {
      overallPct: markMax > 0 ? Math.round((markScore / markMax) * 1000) / 10 : null,
      publishedCount: markRows.length,
      subjects,
      byExamType,
      terms,
      bestSubject: subjects[0] ?? null,
      weakestSubject: subjects.length > 1 ? subjects[subjects.length - 1] : null,
    },
    deadlines: deadlines.slice(0, 12),
    fees,
    exams: { next: nextExam, upcoming: upcomingExams.slice(0, 5) },
    achievements: { count: achievementCount, latest: achievements.slice(0, 5) },
    library: {
      active: libraryItems.length,
      overdue: overdueBooks.length,
      items: libraryItems.map((item) => ({
        id: item.id,
        title: item.title,
        dueAt: item.due_at,
        status: item.status,
      })),
    },
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/student/insights",
  auth: "user",
  requiredRole: ["student", "admin", "sysadmin"],
  rateLimit: { keyPrefix: "student_insights", maxRequests: 60, windowMs: 60_000 },
});
