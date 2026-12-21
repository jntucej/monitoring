// src/app/api/student/attendance/heatmap/route.ts
//
// GET /api/student/attendance/heatmap?weeks=26
//
// Structured attendance heatmap data for the authenticated student. This is
// the drill-down companion to /api/student/insights: insights gives the
// headline attendance number, this endpoint gives the day/week/weekday/month
// intensity grid behind it, including how many sessions were present out of
// how many were held.
//
// Query params:
//   weeks — daily grid window in weeks (4..52, default 26)
//
// Response:
//   {
//     range: { from, to, weeks },
//     overall: { present, absent, late, unmarked, total, pct },
//     daily:   [{ date, present, absent, late, unmarked, total, pct, status }],
//     weekly:  [{ weekStart, weekEnd, present, absent, late, total, pct,
//                 daysMarked, daysPresent, daysAbsent }],
//     weekday: [{ dow, label, present, total, pct, days }],
//     monthly: [{ month, present, total, pct }],
//     subjects:[{ subjectCode, title, present, absent, late, total, pct,
//                 avgTimeMinutes }],
//     streaks: { current, best },
//     todayStatus: "present" | "absent" | "unmarked"
//   }
//
// Every query is scoped to the caller's own person_id. Nothing here exposes
// another student's record. Subject titles are read from academic_courses
// when the attendance meta carries a subject code; missing titles degrade to
// null rather than inventing a name.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok } from "@/server/http/response";
import { getIstDateString } from "@/server/policy/dates";
import type { AuthContext } from "@/lib/authContext";

type DayStatus = "present" | "absent" | "unmarked";

interface DailyRow {
  date: string;
  present: number;
  absent: number;
  late: number;
  total: number;
}

interface DailyHeatmapCell {
  date: string;
  present: number;
  absent: number;
  late: number;
  unmarked: number;
  total: number;
  pct: number | null;
  status: DayStatus;
}

interface WeeklyCell {
  weekStart: string;
  weekEnd: string;
  present: number;
  absent: number;
  late: number;
  total: number;
  pct: number | null;
  daysMarked: number;
  daysPresent: number;
  daysAbsent: number;
}

interface WeekdayCell {
  dow: number;
  label: string;
  present: number;
  total: number;
  pct: number | null;
  days: number;
}

interface MonthlyCell {
  month: string;
  present: number;
  total: number;
  pct: number | null;
}

interface SubjectRow {
  subject_code: string;
  title: string | null;
  present: number;
  absent: number;
  late: number;
  total: number;
  avg_time_minutes: number;
}

interface SubjectCell {
  subjectCode: string;
  title: string | null;
  present: number;
  absent: number;
  late: number;
  total: number;
  pct: number | null;
  avgTimeMinutes: number;
}

const PRESENT_SQL = "upper(trim(status)) IN ('PRESENT','IN','P')";
const ABSENT_SQL = "upper(trim(status)) IN ('ABSENT','OUT','A')";
const LATE_SQL = "upper(trim(status)) IN ('LATE','DELAYED')";

const WEEKDAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

function parseIso(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

function toIso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(iso: string, days: number): string {
  const date = parseIso(iso);
  date.setUTCDate(date.getUTCDate() + days);
  return toIso(date);
}

/** Monday-based week start in UTC date arithmetic (timezone-safe). */
function startOfWeekIso(iso: string): string {
  const date = parseIso(iso);
  const dow = date.getUTCDay(); // 0 = Sunday
  date.setUTCDate(date.getUTCDate() - ((dow + 6) % 7));
  return toIso(date);
}

function pctOf(present: number, total: number): number | null {
  return total > 0 ? Math.round((present / total) * 1000) / 10 : null;
}

function statusOf(present: number, absent: number): DayStatus {
  if (present > 0) return "present";
  if (absent > 0) return "absent";
  return "unmarked";
}

async function safe<T>(label: string, fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    console.warn(
      `[student/attendance/heatmap] ${label} unavailable:`,
      err instanceof Error ? err.message : err,
    );
    return fallback;
  }
}

async function implGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const rawWeeks = Number(req.nextUrl.searchParams.get("weeks") ?? "26");
  const weeks = Number.isFinite(rawWeeks)
    ? Math.max(4, Math.min(52, Math.round(rawWeeks)))
    : 26;

  const today = getIstDateString();
  const rangeStart = addDays(startOfWeekIso(today), -(weeks - 1) * 7);

  const dailyRows = await safe(
    "daily attendance",
    async () => {
      const r = await query<DailyRow>(
        `SELECT to_char(date, 'YYYY-MM-DD') AS date,
                COUNT(*) FILTER (WHERE ${PRESENT_SQL})::int AS present,
                COUNT(*) FILTER (WHERE ${ABSENT_SQL})::int AS absent,
                COUNT(*) FILTER (WHERE ${LATE_SQL})::int AS late,
                COUNT(*)::int AS total
           FROM public.attendance_records
          WHERE person_id = $1
            AND date IS NOT NULL
            AND date >= $2::date
            AND date <= $3::date
          GROUP BY date
          ORDER BY date ASC`,
        [auth.userId, rangeStart, today],
      );
      return r.rows;
    },
    [] as DailyRow[],
  );

  const daily: DailyHeatmapCell[] = dailyRows.map((row) => {
    const present = Number(row.present ?? 0);
    const absent = Number(row.absent ?? 0);
    const late = Number(row.late ?? 0);
    const total = Number(row.total ?? 0);
    return {
      date: row.date,
      present,
      absent,
      late,
      unmarked: Math.max(0, total - present - absent - late),
      total,
      pct: pctOf(present, total),
      status: statusOf(present, absent),
    };
  });

  const byDate = new Map(daily.map((row) => [row.date, row]));

  // Weekly rollups — include every week in the window so the UI can show a
  // complete grid even when a week has no sessions.
  const weekly: WeeklyCell[] = [];
  for (let w = 0; w < weeks; w += 1) {
    const weekStart = addDays(rangeStart, w * 7);
    const weekEnd = addDays(weekStart, 6);
    let present = 0;
    let absent = 0;
    let late = 0;
    let total = 0;
    let daysMarked = 0;
    let daysPresent = 0;
    let daysAbsent = 0;

    for (let d = 0; d < 7; d += 1) {
      const cell = byDate.get(addDays(weekStart, d));
      if (!cell) continue;
      present += cell.present;
      absent += cell.absent;
      late += cell.late;
      total += cell.total;
      daysMarked += 1;
      if (cell.status === "present") daysPresent += 1;
      if (cell.status === "absent") daysAbsent += 1;
    }

    weekly.push({
      weekStart,
      weekEnd,
      present,
      absent,
      late,
      total,
      pct: pctOf(present, total),
      daysMarked,
      daysPresent,
      daysAbsent,
    });
  }

  // Weekday pattern (Mon → Sun) across the whole window.
  const weekdayOrder = [1, 2, 3, 4, 5, 6, 0];
  const weekday: WeekdayCell[] = weekdayOrder.map((dow) => {
    let present = 0;
    let total = 0;
    let days = 0;
    for (const cell of daily) {
      if (parseIso(cell.date).getUTCDay() !== dow) continue;
      present += cell.present;
      total += cell.total;
      days += 1;
    }
    return {
      dow,
      label: WEEKDAY_LABELS[dow],
      present,
      total,
      pct: pctOf(present, total),
      days,
    };
  });

  // Monthly rollups inside the window (oldest → newest).
  const monthMap = new Map<string, { present: number; total: number }>();
  for (const cell of daily) {
    const month = cell.date.slice(0, 7);
    const prev = monthMap.get(month) ?? { present: 0, total: 0 };
    monthMap.set(month, {
      present: prev.present + cell.present,
      total: prev.total + cell.total,
    });
  }
  const monthly: MonthlyCell[] = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, value]) => ({
      month,
      present: value.present,
      total: value.total,
      pct: pctOf(value.present, value.total),
    }));

  // All-time subject breakdown. The attendance meta carries the subject code
  // on faculty/live-session writes; legacy rows without it are grouped as
  // UNMAPPED so they are visible instead of silently dropped.
  const subjects: SubjectCell[] = await safe(
    "subject attendance",
    async () => {
      const r = await query<SubjectRow>(
        `SELECT COALESCE(NULLIF(UPPER(TRIM(ar.meta->>'subject_code')), ''), 'UNMAPPED') AS subject_code,
                MAX(ac.title) AS title,
                COUNT(*) FILTER (WHERE upper(trim(ar.status)) IN ('PRESENT','IN','P'))::int AS present,
                COUNT(*) FILTER (WHERE upper(trim(ar.status)) IN ('ABSENT','OUT','A'))::int AS absent,
                COUNT(*) FILTER (WHERE upper(trim(ar.status)) IN ('LATE','DELAYED'))::int AS late,
                COUNT(*)::int AS total,
                COALESCE(
                  AVG(EXTRACT(EPOCH FROM (ar.time_out - ar.time_in)) / 60)
                    FILTER (WHERE ar.time_in IS NOT NULL AND ar.time_out IS NOT NULL),
                  0
                )::float AS avg_time_minutes
           FROM public.attendance_records ar
           LEFT JOIN public.academic_courses ac
             ON upper(ac.code) = NULLIF(UPPER(TRIM(ar.meta->>'subject_code')), '')
          WHERE ar.person_id = $1
          GROUP BY 1
          ORDER BY total DESC
          LIMIT 60`,
        [auth.userId],
      );
      return r.rows.map((row) => {
        const present = Number(row.present ?? 0);
        const absent = Number(row.absent ?? 0);
        const late = Number(row.late ?? 0);
        const total = Number(row.total ?? 0);
        return {
          subjectCode: row.subject_code,
          title: row.title,
          present,
          absent,
          late,
          total,
          pct: pctOf(present, total),
          avgTimeMinutes: Math.round(Number(row.avg_time_minutes ?? 0)),
        };
      });
    },
    [] as SubjectCell[],
  );

  const overall = daily.reduce(
    (acc, cell) => {
      acc.present += cell.present;
      acc.absent += cell.absent;
      acc.late += cell.late;
      acc.unmarked += cell.unmarked;
      acc.total += cell.total;
      return acc;
    },
    { present: 0, absent: 0, late: 0, unmarked: 0, total: 0 },
  );

  let best = 0;
  let run = 0;
  for (const cell of daily) {
    if (cell.status === "present") {
      run += 1;
      best = Math.max(best, run);
    } else if (cell.status === "absent") {
      run = 0;
    }
  }
  let current = 0;
  for (let i = daily.length - 1; i >= 0; i -= 1) {
    if (daily[i].status === "present") current += 1;
    else if (daily[i].status === "absent") break;
  }

  return ok({
    generatedAt: new Date().toISOString(),
    range: { from: rangeStart, to: today, weeks },
    overall: {
      ...overall,
      pct: pctOf(overall.present, overall.total),
    },
    daily,
    weekly,
    weekday,
    monthly,
    subjects,
    streaks: { current, best },
    todayStatus: byDate.get(today)?.status ?? "unmarked",
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/student/attendance/heatmap",
  auth: "user",
  requiredRole: ["student"],
  rateLimit: {
    keyPrefix: "student-attendance-heatmap",
    maxRequests: 60,
    windowMs: 60_000,
  },
});

export const dynamic = "force-dynamic";
