/**
 * GET /api/student/attendance/overview
 *
 * Rich attendance overview: current period + previous period + 30-day daily
 * series + next classes (from class_periods / class_flexible).
 *
 * Query params:
 *   period   — "today" | "this-week" | "last-week" | "this-month" | "last-month" | "all"
 *   month    — optional "YYYY-MM"; when set, `daily` returns that calendar
 *               month (month-to-date, or full past month) instead of the fixed
 *               last-30-days window. Lets the reactive calendar auto-refresh.
 */

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

type PeriodKey = "today" | "this-week" | "last-week" | "this-month" | "last-month" | "all";

function periodRange(key: PeriodKey, now = new Date()): { from: string; to: string; label: string } {
  const d = (x: Date) => x.toISOString().slice(0, 10);
  const today = d(now);
  const y = now.getFullYear();
  const m = now.getMonth();
  const dd = now.getDate();
  const diff = now.getDay() === 0 ? -6 : 1 - now.getDay();

  switch (key) {
    case "this-week": {
      const start = new Date(now);
      start.setDate(dd + diff);
      return { from: d(start), to: today, label: "This week" };
    }
    case "last-week": {
      const start = new Date(now);
      start.setDate(dd + diff - 7);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return { from: d(start), to: d(end), label: "Last week" };
    }
    case "this-month":
      return { from: d(new Date(y, m, 1)), to: today, label: "This month" };
    case "last-month":
      return {
        from: d(new Date(y, m - 1, 1)),
        to: d(new Date(y, m, 0)),
        label: "Last month",
      };
    default:
      return { from: today, to: today, label: "Today" };
  }
}

function prevPeriodOf(key: PeriodKey, now = new Date()): { from: string; to: string } {
  switch (key) {
    case "this-week": {
      const diff = now.getDay() === 0 ? -6 : 1 - now.getDay();
      const start = new Date(now);
      start.setDate(now.getDate() + diff - 7);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return { from: end.toISOString().slice(0, 10), to: start.toISOString().slice(0, 10) };
    }
    case "this-month": {
      const y = now.getFullYear();
      const m = now.getMonth();
      return {
        from: new Date(y, m - 1, 1).toISOString().slice(0, 10),
        to: new Date(y, m, 0).toISOString().slice(0, 10),
      };
    }
    case "last-week": {
      const diff = now.getDay() === 0 ? -6 : 1 - now.getDay();
      const start = new Date(now);
      start.setDate(now.getDate() + diff - 14);
      const end = new Date(start);
      end.setDate(start.getDate() + 6);
      return { from: start.toISOString().slice(0, 10), to: end.toISOString().slice(0, 10) };
    }
    case "last-month": {
      const y = now.getFullYear();
      const m = now.getMonth();
      return {
        from: new Date(y, m - 2, 1).toISOString().slice(0, 10),
        to: new Date(y, m - 1, 0).toISOString().slice(0, 10),
      };
    }
    default:
      return { from: now.toISOString().slice(0, 10), to: now.toISOString().slice(0, 10) };
  }
}

async function implGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const sp = req.nextUrl.searchParams;
  const period = (sp.get("period") ?? "this-month") as PeriodKey;
  // ?month=YYYY-MM overrides the daily window to that calendar month.
  const monthParam = sp.get("month");
  let dailyFrom: string;
  let dailyTo: string;
  if (monthParam && /^\d{4}-\d{2}$/.test(monthParam)) {
    const [yy, mm] = monthParam.split("-").map(Number);
    const today = new Date();
    const isCurrentMonth = yy === today.getFullYear() && mm - 1 === today.getMonth();
    const pad = (n: number) => String(n).padStart(2, "0");
    dailyFrom = `${yy}-${pad(mm)}-01`;
    dailyTo = isCurrentMonth
      ? today.toISOString().slice(0, 10)
      : new Date(yy, mm, 0).toISOString().slice(0, 10);
  } else {
    dailyFrom = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
    dailyTo = new Date().toISOString().slice(0, 10);
  }
  const { from, to, label } = periodRange(period);
  const prev = prevPeriodOf(period);

  // Resolve the student's class(es) — class_id may not exist on attendance_records
  const classR = await query<{ class_id: string }>(
    `SELECT DISTINCT c.id::text AS class_id
       FROM public.student_details sd
       JOIN public.users u ON u.id = sd.user_id
       LEFT JOIN public.classes c ON c.department_id = sd.department
         AND c.year = sd.year::int
         AND c.section = sd.section
      WHERE u.id = $1::uuid`,
    [auth.userId]
  );
  const classIds = classR.rows.map((r) => r.class_id).filter(Boolean);

  if (classIds.length === 0) {
    return ok({
      period: label,
      range: { from, to },
      summary: { present: 0, absent: 0, unmarked: 0, total: 0, pct: 0 },
      prev: { present: 0, absent: 0, unmarked: 0, total: 0, pct: 0 },
      delta: 0,
      leave: { requests: 0, active: 0 },
      condonation: null,
      openDisputes: 0,
      daily: [],
      nextClasses: [],
    });
  }

  // Current period attendance
  const curR = await query<{ status: string; total: string }>(
    `SELECT status, COUNT(*)::text AS total
       FROM public.attendance_records
      WHERE person_id = $1::uuid
        AND date >= $2::date AND date <= $3::date
      GROUP BY status`,
    [auth.userId, from, to]
  );
  let curPresent = 0, curAbsent = 0, curUnmarked = 0;
  for (const r of curR.rows) {
    const up = (r.status ?? "").toUpperCase();
    if (up === "PRESENT" || up === "IN") curPresent += Number(r.total);
    else if (up === "ABSENT" || up === "OUT") curAbsent += Number(r.total);
    else curUnmarked += Number(r.total);
  }
  const curTotal = curPresent + curAbsent + curUnmarked;
  const curPct = curTotal > 0 ? Math.round((curPresent / curTotal) * 100) : 0;

  // Previous period
  const prevR = await query<{ status: string; total: string }>(
    `SELECT status, COUNT(*)::text AS total
       FROM public.attendance_records
      WHERE person_id = $1::uuid
        AND date >= $2::date AND date <= $3::date
      GROUP BY status`,
    [auth.userId, prev.from, prev.to]
  );
  let prevPresent = 0, prevAbsent = 0;
  for (const r of prevR.rows) {
    const up = (r.status ?? "").toUpperCase();
    if (up === "PRESENT" || up === "IN") prevPresent += Number(r.total);
    else if (up === "ABSENT" || up === "OUT") prevAbsent += Number(r.total);
  }
  const prevTotal = prevPresent + prevAbsent;
  const prevPct = prevTotal > 0 ? Math.round((prevPresent / prevTotal) * 100) : 0;

  // Daily series for the requested window (?month=YYYY-MM or last 30 days)
  const dailyR = await query<{ date: string; status: string | null }>(
    `SELECT to_char(g.d::date, 'YYYY-MM-DD') AS date,
            ar.status
       FROM generate_series($2::date, $3::date, '1 day'::interval) g(d)
       LEFT JOIN public.attendance_records ar
         ON ar.person_id = $1::uuid AND ar.date = g.d::date
      ORDER BY g.d`,
    [auth.userId, dailyFrom, dailyTo]
  );
  const daily = dailyR.rows.map((r) => ({ date: r.date, status: r.status }));

  // Next 5 classes today (class_periods for today's day-of-week, joined with faculty)
  const todayDow = new Date().getDay() || 7;
  const nextR = await query<{
    period_no: string;
    start_time: string;
    end_time: string;
    hall: string;
    faculty_name: string;
    subject_code: string | null;
  }>(
    `SELECT cp.period_no::text,
          to_char(cp.start_time, 'HH24:MI') AS start_time,
          to_char(cp.end_time, 'HH24:MI') AS end_time,
          cp.hall,
          COALESCE(u.name, 'TBA') AS faculty_name,
          (SELECT cs.subject_code FROM public.class_schedule cs
            WHERE cs.class_id = cp.class_id AND cs.subject_code IS NOT NULL
            ORDER BY cs.created_at DESC LIMIT 1) AS subject_code
     FROM public.class_periods cp
     LEFT JOIN public.users u ON u.id = cp.faculty_id
      WHERE cp.class_id = ANY($1::uuid[])
        AND cp.day_of_week = $2
      ORDER BY cp.start_time
      LIMIT 5`,
    [classIds, todayDow]
  );

  // Flexible overrides for today
  const flexR = await query<{
    session_date: string;
    start_time: string;
    end_time: string;
    hall: string;
    type: string;
  }>(
    `SELECT to_char(cf.session_date, 'YYYY-MM-DD') AS session_date,
            to_char(cf.start_time, 'HH24:MI') AS start_time,
            to_char(cf.end_time, 'HH24:MI') AS end_time,
            cf.hall,
            cf.type
       FROM public.class_flexible cf
      WHERE cf.class_id = ANY($1::uuid[])
        AND cf.session_date = CURRENT_DATE
      ORDER BY cf.start_time`,
    [classIds]
  );

  // Active leave requests this month (hostel leave chain)
  const leaveR = await query<{ n: number; active: number }>(
    `SELECT
       COUNT(*)::int AS n,
       COUNT(*) FILTER (
         WHERE status IN ('WARDEN_APPROVED','PARENT_ACKNOWLEDGED','GATE_ISSUED')
       )::int AS active
     FROM public.leave_requests
     WHERE student_id = $1::uuid
       AND to_ts >= $2::date
       AND from_ts <= $3::date`,
    [auth.userId, from, to],
  );
  const leaveCount = leaveR.rows[0]?.n ?? 0;
  const activeLeaveCount = leaveR.rows[0]?.active ?? 0;

  // Most recent condonation application status (if any)
  const condR = await query<{ status: string; grounds_category: string; aggregate_pct: string }>(
    `SELECT status, grounds_category, aggregate_pct::text AS aggregate_pct
       FROM public.attendance_condonations
      WHERE student_id = $1::uuid
      ORDER BY created_at DESC NULLS LAST
      LIMIT 1`,
    [auth.userId],
  );
  const condonation = condR.rows[0]
    ? { status: condR.rows[0].status, grounds: condR.rows[0].grounds_category, submittedPct: Number(condR.rows[0].aggregate_pct) }
    : null;

  // Open disputes count
  const dispR = await query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM public.attendance_disputes
      WHERE person_id = $1::uuid AND status = 'OPEN'`,
    [auth.userId],
  );
  const openDisputes = dispR.rows[0]?.n ?? 0;

  return ok({
    period: label,
    range: { from, to },
    summary: { present: curPresent, absent: curAbsent, unmarked: curUnmarked, total: curTotal, pct: curPct },
    prev: { present: prevPresent, absent: prevAbsent, total: prevTotal, pct: prevPct },
    delta: curPct - prevPct,
    leave: { requests: leaveCount, active: activeLeaveCount },
    condonation,
    openDisputes,
    daily,
    nextClasses: nextR.rows.map((r) => ({
      periodNo: Number(r.period_no),
      start: r.start_time,
      end: r.end_time,
      hall: r.hall,
      faculty: r.faculty_name,
      subject: r.subject_code,
    })),
    flexibleToday: flexR.rows.map((r) => ({
      date: r.session_date,
      start: r.start_time,
      end: r.end_time,
      hall: r.hall,
      type: r.type,
    })),
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/student/attendance/overview",
  auth: "user",
  requiredRole: ["student"],
  rateLimit: { keyPrefix: "student-attendance-overview", maxRequests: 30, windowMs: 60_000 },
});
