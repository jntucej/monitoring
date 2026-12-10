/**
 * GET /api/student/attendance
 *
 * Student's attendance with period selector, per-subject breakdown,
 * disputes, next schedule, and last-month comparison.
 *
 * Query params:
 *   period  — "this-month" | "last-month" | "all-time" (default "this-month")
 *   month   — "YYYY-MM" override (ignored if period is set)
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

interface AttendanceSummaryRow {
  total: string;
  present: string;
  absent: string;
  unmarked: string;
}

interface SubjectBreakdownRow {
  subject_code: string | null;
  present: string;
  absent: string;
  total: string;
  avg_time_minutes: string;
}

interface DisputeRow {
  id: string;
  date: string;
  reason: string;
  status: string;
  created_at: string;
  resolved_at: string | null;
}

interface ScheduleRow {
  date: string;
  subject_code: string | null;
  faculty_name: string;
  time_in: string;
  time_out: string;
}

function periodRange(period: string, now = new Date()): { from: string; to: string } {
  const y = now.getFullYear();
  const m = now.getMonth(); // 0-based

  switch (period) {
    case "last-month": {
      const lm = new Date(y, m - 1, 1);
      const ly = lm.getFullYear();
      const lmm = lm.getMonth();
      return {
        from: `${ly}-${String(lmm + 1).padStart(2, "0")}-01`,
        to: new Date(ly, lmm + 1, 0).toISOString().slice(0, 10),
      };
    }
    case "all-time":
      return { from: "2000-01-01", to: now.toISOString().slice(0, 10) };
    default: // this-month
      return {
        from: `${y}-${String(m + 1).padStart(2, "0")}-01`,
        to: now.toISOString().slice(0, 10),
      };
  }
}

async function implGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const sp = req.nextUrl.searchParams;
  const period = sp.get("period") ?? "this-month";
  const { from, to } = periodRange(period);

  // Last month for delta comparison
  const now = new Date();
  const lmStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lmEnd = new Date(now.getFullYear(), now.getMonth(), 0);
  const lmFrom = `${lmStart.getFullYear()}-${String(lmStart.getMonth() + 1).padStart(2, "0")}-01`;
  const lmTo = lmEnd.toISOString().slice(0, 10);

  const [summary, subjects, disputes, schedule, lastMonth] = await Promise.all([
    // Current period summary
    query<AttendanceSummaryRow>(
      `SELECT COUNT(*)::text AS total,
              COALESCE(SUM(CASE WHEN status IN ('present','late') THEN 1 ELSE 0 END), 0)::text AS present,
              COALESCE(SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END), 0)::text AS absent,
              COALESCE(SUM(CASE WHEN status IS NULL OR status = 'unmarked' THEN 1 ELSE 0 END), 0)::text AS unmarked
         FROM attendance_records
        WHERE person_id = $1 AND date >= $2 AND date <= $3`,
      [auth.userId, from, to]
    ),
    // Per-subject breakdown — subject codes live in the attendance meta
    // JSONB (the subject-mapping layer: assignments.subject_code feeds the
    // seed). A missing subject for a record is 'UNMAPPED', never a fake 0/0
    // row; avg time is minutes across the subject's sessions.
    query<SubjectBreakdownRow>(
      `SELECT COALESCE(ar.meta->>'subject_code', 'UNMAPPED') AS subject_code,
              COALESCE(SUM(CASE WHEN ar.status IN ('present','late') THEN 1 ELSE 0 END), 0)::text AS present,
              COALESCE(SUM(CASE WHEN ar.status = 'absent' THEN 1 ELSE 0 END), 0)::text AS absent,
              COUNT(*)::text AS total,
              COALESCE(
                AVG(EXTRACT(EPOCH FROM (ar.time_out - ar.time_in)) / 60)
                  FILTER (WHERE ar.time_in IS NOT NULL AND ar.time_out IS NOT NULL),
                0)::text AS avg_time_minutes
         FROM attendance_records ar
        WHERE ar.person_id = $1 AND ar.date >= $2 AND ar.date <= $3
        GROUP BY COALESCE(ar.meta->>'subject_code', 'UNMAPPED')
        ORDER BY total DESC`,
      [auth.userId, from, to]
    ),
    // Open disputes
    query<DisputeRow>(
      `SELECT id::text, to_char(date, 'YYYY-MM-DD') AS date, reason, status,
              to_char(created_at, 'YYYY-MM-DD HH24:MI') AS created_at,
              CASE WHEN resolved_at IS NULL THEN NULL ELSE to_char(resolved_at, 'YYYY-MM-DD HH24:MI') END AS resolved_at
         FROM attendance_disputes
        WHERE person_id = $1 AND status NOT IN ('RESOLVED', 'DISMISSED')
        ORDER BY created_at DESC
        LIMIT 20`,
      [auth.userId]
    ),
    // Next 5 upcoming slots (today, from the live class_periods timetable for
    // this student's class — joined through classes + student_details).
    // Falls back to an empty list when the student has no class mapping yet.
    query<ScheduleRow>(
      `SELECT CASE cps.day_of_week
                WHEN 1 THEN 'Mon' WHEN 2 THEN 'Tue' WHEN 3 THEN 'Wed'
                WHEN 4 THEN 'Thu' WHEN 5 THEN 'Fri' WHEN 6 THEN 'Sat'
                ELSE 'Sun' END || ' ' || to_char(cps.start_time, 'HH24:MI') AS date,
              a.subject_code,
              COALESCE(f.name, 'TBA') AS faculty_name,
              to_char(cps.start_time, 'HH24:MI') AS time_in,
              to_char(cps.end_time, 'HH24:MI') AS time_out
         FROM public.class_periods cps
         JOIN public.classes c ON c.id = cps.class_id
         LEFT JOIN public.users f ON f.id = cps.faculty_id
         LEFT JOIN LATERAL (
           SELECT subject_code FROM public.class_schedule
            WHERE class_id = c.id AND subject_code IS NOT NULL
            ORDER BY created_at DESC LIMIT 1
         ) a ON TRUE
         JOIN public.student_details sd ON sd.user_id = $1
        WHERE c.department_id = sd.department
          AND c.year = sd.year
          AND c.section = sd.section
          AND cps.day_of_week = (EXTRACT(ISODOW FROM CURRENT_DATE))::int
        ORDER BY cps.period_no
        LIMIT 5`,
      [auth.userId]
    ),
    // Last month summary for delta
    query<AttendanceSummaryRow>(
      `SELECT COUNT(*)::text AS total,
              COALESCE(SUM(CASE WHEN status IN ('present','late') THEN 1 ELSE 0 END), 0)::text AS present
         FROM attendance_records
        WHERE person_id = $1 AND date >= $2 AND date <= $3`,
      [auth.userId, lmFrom, lmTo]
    ),
  ]);

  const s = summary.rows[0];
  const total = Number(s?.total ?? 0);
  const present = Number(s?.present ?? 0);
  const absent = Number(s?.absent ?? 0);
  const unmarked = Number(s?.unmarked ?? 0);
  const pct = total > 0 ? Math.round((present / total) * 100) : 0;

  const lmTotal = Number(lastMonth.rows[0]?.total ?? 0);
  const lmPresent = Number(lastMonth.rows[0]?.present ?? 0);
  const lmPct = lmTotal > 0 ? Math.round((lmPresent / lmTotal) * 100) : null;

  return ok({
    period,
    range: { from, to },
    summary: {
      total, present, absent, unmarked,
      pct,
      lastMonthPct: lmPct,
      delta: lmPct !== null ? pct - lmPct : null,
    },
    subjects: subjects.rows.map((r) => ({
      classId: r.subject_code === "UNMAPPED" ? null : r.subject_code,
      present: Number(r.present),
      absent: Number(r.absent),
      total: Number(r.total),
      pct: Number(r.total) > 0 ? Math.round((Number(r.present) / Number(r.total)) * 100) : 0,
      avgTimeMinutes: Math.round(Number(r.avg_time_minutes)),
    })),
    disputes: disputes.rows.map((d) => ({
      id: d.id,
      date: d.date,
      reason: d.reason,
      status: d.status,
      createdAt: d.created_at,
      resolvedAt: d.resolved_at,
    })),
    upcoming: schedule.rows.map((r) => ({
      date: r.date,
      subject: r.subject_code,
      faculty: r.faculty_name,
      timeIn: r.time_in,
      timeOut: r.time_out,
    })),
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/student/attendance",
  auth: "user",
  requiredRole: ["student"],
  rateLimit: { keyPrefix: "student-attendance", maxRequests: 30, windowMs: 60_000 },
});
