// GET /api/vp/academics/schedule?weekStart=YYYY-MM-DD
//
// VP/principal weekly timetable: for a Monday-based week, returns every active
// class_period grouped by department -> class, with each period resolved to a
// date and a runtime status (in_progress / upcoming / past / scheduled /
// substituted / cancelled / holiday) computed in IST. Honors campus + class
// holidays. Used by /vice-principal/academics and /principal/academics.
//
// "Current version" per slot = latest created_at per (class, day, period);
// superseded versions are ignored and cancelled slots are excluded.
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { getHolidays, holidaysAffectingClass } from "@/lib/holidays";
import { toISTDateForCron } from "@/lib/class-session";
import type { AuthContext } from "@/lib/authContext";

const IST_OFFSET_MS = 5.5 * 3_600_000;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Current time as HH:MM:SS in IST. */
function istNowHms(): string {
  const d = new Date(Date.now() + IST_OFFSET_MS);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

/** Normalise a Postgres TIME (string "HH:MM:SS" or Date) to "HH:MM". */
function hhmm(v: string | Date | null): string {
  if (!v) return "";
  const s = v instanceof Date ? v.toISOString().slice(11, 16) : String(v);
  return s.slice(0, 5);
}

function addDaysISO(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Monday (YYYY-MM-DD) containing the given ISO date. */
function mondayOf(iso: string): string {
  const dow = new Date(`${iso}T00:00:00Z`).getUTCDay(); // 0=Sun..6=Sat
  return addDaysISO(iso, dow === 0 ? -6 : 1 - dow);
}

interface PeriodRow {
  id: string;
  class_id: string;
  period_no: number;
  day_of_week: number; // 1=Mon..7=Sun
  start_time: string | Date;
  end_time: string | Date;
  hall: string | null;
  faculty_id: string | null;
  substitute_faculty_id: string | null;
  slot_status: string | null;
  department_id: string;
  department_name: string | null;
  class_name: string | null;
  class_year: number | null;
  class_section: string | null;
  class_teacher_id: string | null;
  faculty_name: string | null;
  substitute_name: string | null;
  class_teacher_name: string | null;
}

type RowStatus =
  | "in_progress"
  | "upcoming"
  | "past"
  | "scheduled"
  | "substituted"
  | "cancelled"
  | "holiday";

interface PeriodVM {
  id: string;
  date: string;
  day: number; // 1=Mon..7=Sun
  periodNo: number;
  start: string;
  end: string;
  facultyName: string;
  hall: string;
  status: RowStatus;
}

interface ClassVM {
  id: string;
  name: string;
  section: string;
  year: number;
  classTeacherName: string;
  periods: PeriodVM[];
}

interface DepartmentVM {
  code: string;
  name: string;
  hodName: string;
  classes: ClassVM[];
}

async function implGet(_req: NextRequest, { auth }: { auth: AuthContext }) {
  const param = _req.nextUrl.searchParams.get("weekStart");
  const todayIST = toISTDateForCron(new Date());
  const weekStart = param ? mondayOf(param) : mondayOf(todayIST);
  const weekEnd = addDaysISO(weekStart, 6);

  const holidays = await getHolidays(weekStart, weekEnd);

  // One row per (class, day, period): latest version, excluding cancelled.
  const { rows } = await query<PeriodRow>(
    `SELECT t.id, t.class_id, t.period_no, t.day_of_week,
            t.start_time, t.end_time, t.hall, t.faculty_id,
            t.substitute_faculty_id, t.slot_status,
            c.department_id, d.name AS department_name,
            c.name AS class_name, c.year AS class_year, c.section AS class_section,
            c.class_teacher_id,
            u.name AS faculty_name,
            us.name AS substitute_name,
            ct.name AS class_teacher_name
       FROM (
         SELECT cp.*, ROW_NUMBER() OVER (
                  PARTITION BY cp.class_id, cp.day_of_week, cp.period_no
                  ORDER BY cp.created_at DESC
                ) AS rn
           FROM public.class_periods cp
          WHERE cp.slot_status IS DISTINCT FROM 'cancelled'
       ) t
       JOIN public.classes c ON c.id = t.class_id AND c.is_active = TRUE
       LEFT JOIN public.departments d ON d.code = c.department_id
       LEFT JOIN public.users u ON u.id = t.faculty_id
       LEFT JOIN public.users us ON us.id = t.substitute_faculty_id
       LEFT JOIN public.users ct ON ct.id = c.class_teacher_id
      WHERE t.rn = 1
      ORDER BY c.department_id, c.id, t.day_of_week, t.period_no`,
  ).catch((err) => {
    console.error("[vp/academics/schedule] query failed", err);
    return { rows: [] as PeriodRow[] };
  });

  const nowHms = istNowHms();
  const grouped = new Map<string, DepartmentVM>();

  for (const r of rows) {
    const date = addDaysISO(weekStart, r.day_of_week - 1);
    const isHoliday =
      holidaysAffectingClass(holidays, r.class_id, date).length > 0;
    const substituted =
      r.slot_status === "substituted" && !!r.substitute_faculty_id;

    let status: RowStatus;
    if (isHoliday) status = "holiday";
    else if (date === todayIST) {
      if (nowHms < hhmm(r.start_time)) status = "upcoming";
      else if (nowHms < hhmm(r.end_time)) status = "in_progress";
      else status = "past";
    } else status = "scheduled";

    const period: PeriodVM = {
      id: r.id,
      date,
      day: r.day_of_week,
      periodNo: r.period_no,
      start: hhmm(r.start_time),
      end: hhmm(r.end_time),
      facultyName: substituted
        ? (r.substitute_name ?? r.faculty_name ?? "")
        : (r.faculty_name ?? ""),
      hall: r.hall ?? "",
      status,
    };

    const deptCode = r.department_id || "—";
    let dept = grouped.get(deptCode);
    if (!dept) {
      dept = {
        code: deptCode,
        name: r.department_name ?? deptCode,
        hodName: "",
        classes: [],
      };
      grouped.set(deptCode, dept);
    }
    let cls = dept.classes.find((c) => c.id === r.class_id);
    if (!cls) {
      cls = {
        id: r.class_id,
        name:
          r.class_name ??
          `Class ${r.class_year ?? ""}${r.class_section ? " " + r.class_section : ""}`.trim(),
        section: r.class_section ?? "",
        year: r.class_year ?? 0,
        classTeacherName: r.class_teacher_name ?? "",
        periods: [],
      };
      dept.classes.push(cls);
    }
    cls.periods.push(period);
  }

  const departments = Array.from(grouped.values()).map((d) => ({
    ...d,
    classes: d.classes.sort(
      (a, b) => a.year - b.year || a.section.localeCompare(b.section),
    ),
  }));

  return ok({
    weekStart,
    weekEnd,
    today: todayIST,
    departments,
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/vp/academics/schedule",
  auth: "user",
  requiredRole: ["vice_principal", "principal", "admin", "sysadmin"],
});
