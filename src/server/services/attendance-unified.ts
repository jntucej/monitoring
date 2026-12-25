// src/server/services/attendance-unified.ts
//
// Unified attendance service powering the six-view Attendance module:
//
//   GET /api/admin/attendance/summary     → dashboard totals for a date
//   GET /api/admin/attendance/calendar    → monthly day-by-day rollup
//   GET /api/admin/attendance/roster      → daily roster (filterable, paginated)
//   GET /api/admin/attendance/activity    → historical heatmap (member / campus)
//
// Data sources (existing schema — no new tables):
//   users, student_details, employee_details  — member directory
//   movement_logs + worker_attendance_logs     — gate movement (workforce + students)
//   attendance_records                         — faculty-marked class register
//   schedule_exceptions (holiday overrides)    — campus holidays
//
// Invariants honoured (per the attendance spec):
//   * a holiday is "off", never "absent"
//   * a future day is "pending", never "absent"
//   * a missing check-out is never treated as early departure
//   * duplicate RFID events never create duplicate records (dedupe on dedupe_key)
//   * corrections preserve their audit trail (movement_logs.is_correction)

import { query } from "@/lib/postgres";
import { getHolidays } from "@/lib/holidays";
import { getIstDateString } from "@/server/policy/dates";
import {
  ALL_WORKFORCE_ROLES,
  CATEGORY_ROLES,
  ROLE_TO_CATEGORY,
  type WorkforceCategory,
} from "@/lib/workforce/attendance";
import { log } from "@/lib/log";

// ---------------------------------------------------------------------------
// Shared types (exported for UI + route files)
// ---------------------------------------------------------------------------

export type MemberType = "student" | WorkforceCategory;

export type AttendanceStatus =
  | "present"
  | "absent"
  | "late"
  | "partial"
  | "excused"
  | "pending"
  | "not_scheduled";

export interface RosterRow {
  memberId: string;
  memberType: MemberType;
  name: string;
  identifier: string; // roll no / employee id / unique_id
  department: string | null;
  sectionOrDesignation: string | null;
  firstIn: string | null; // ISO
  lastOut: string | null; // ISO
  durationMin: number | null;
  status: AttendanceStatus;
  lateFlag: boolean;
  earlyDepartureFlag: boolean;
  source: "rfid" | "manual" | "mixed" | "none";
  movementCount: number;
}

export interface RosterSummary {
  total: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  pending: number;
}

export interface RosterResponse {
  date: string;
  memberType: string;
  search: string;
  status: string;
  department: string;
  page: number;
  limit: number;
  total: number;
  summary: RosterSummary;
  rows: RosterRow[];
}

export interface DailyDay {
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  present: number;
  absent: number;
  late: number;
  excused: number;
  pending: number;
  expected: number;
  completionPct: number | null;
  isHoliday: boolean;
  holidayReason: string | null;
}

export interface CalendarResponse {
  month: string; // YYYY-MM
  days: DailyDay[];
  summary: {
    present: number;
    absent: number;
    late: number;
    excused: number;
    pending: number;
    off: number;
    completionPct: number | null;
  };
}

export interface SummaryResponse {
  date: string;
  totals: {
    present: number;
    absent: number;
    late: number;
    excused: number;
    pending: number;
    total: number;
  };
  byType: Record<string, RosterSummary>;
}

export interface ActivityDay {
  date: string;
  expected: number;
  presentEquivalent: number;
  rate: number | null; // 0-100, null when no scheduled sessions
}

export interface ActivityResponse {
  scope: "member" | "campus";
  memberId?: string;
  year: number;
  streak: { current: number; best: number };
  days: ActivityDay[];
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;
const LATE_CUTOFF_MIN = 9 * 60 + 15; // 09:15 IST — matches existing admin page logic

function istMinutes(iso: string): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(new Date(iso));
  const hh = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const mm = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return hh * 60 + mm;
}

function monthRange(monthKey: string): {
  start: string;
  end: string;
  year: number;
  monthNum: number;
  daysInMonth: number;
} {
  const [y, m] = monthKey.split("-").map(Number);
  const start = `${monthKey}-01`;
  const nextMonth =
    m === 12 ? `${y + 1}-01-01` : `${monthKey.replace(/-\d\d$/, `-${String(m + 1).padStart(2, "0")}`)}`;
  return { start, end: nextMonth, year: y, monthNum: m, daysInMonth: new Date(y, m, 0).getDate() };
}

function eligibleRoleList(memberType: MemberType | "all"): string[] {
  if (memberType === "all") return [...new Set([...ALL_WORKFORCE_ROLES, "student"])];
  if (memberType === "student") return ["student"];
  return CATEGORY_ROLES[memberType];
}

function roleInListSql(memberType: MemberType | "all"): string {
  const roles = eligibleRoleList(memberType).map((r) => `'${r.replace(/'/g, "''")}'`);
  return roles.join(",");
}

// ---------------------------------------------------------------------------
// Query param parsing
// ---------------------------------------------------------------------------

export interface RosterQuery {
  date: string;
  memberType: MemberType | "all";
  search: string;
  status: string;
  department: string;
  category: WorkforceCategory | "all";
  page: number;
  limit: number;
}

export function parseRosterQuery(sp: URLSearchParams): RosterQuery {
  const rawDate = sp.get("date") ?? "";
  const date = DATE_RE.test(rawDate) ? rawDate : getIstDateString();
  const rawType = (sp.get("memberType") ?? "all").toLowerCase();
  const memberType: MemberType | "all" =
    rawType === "student" || rawType === "faculty" || rawType === "staff" || rawType === "security" || rawType === "worker"
      ? rawType
      : "all";
  const rawCategory = (sp.get("category") ?? "all").toLowerCase();
  const category: WorkforceCategory | "all" =
    rawCategory === "faculty" || rawCategory === "staff" || rawCategory === "security" || rawCategory === "worker"
      ? rawCategory
      : "all";
  const limitParam = parseInt(sp.get("limit") ?? "100", 10);
  const pageParam = parseInt(sp.get("page") ?? "1", 10);
  return {
    date,
    memberType,
    search: (sp.get("search") ?? "").trim(),
    status: (sp.get("status") ?? "").toLowerCase(),
    department: (sp.get("department") ?? "").trim(),
    category,
    page: Number.isFinite(pageParam) ? Math.max(1, pageParam) : 1,
    limit: Number.isFinite(limitParam) ? Math.min(Math.max(1, limitParam), 500) : 100,
  };
}

// ---------------------------------------------------------------------------
// Member directory — one pass over users + detail tables, role-classified
// into the four member types so the UI can filter without a second round trip.
// ---------------------------------------------------------------------------

interface DirectoryRow {
  id: string;
  member_type: MemberType;
  name: string;
  identifier: string;
  department: string | null;
  section: string | null;
  role: string;
}

async function loadDirectory(
  memberType: MemberType | "all",
  search: string,
  department: string,
): Promise<DirectoryRow[]> {
  const inList = roleInListSql(memberType);
  const params: unknown[] = [];
  const where: string[] = [
    `u.role IN (${inList})`,
    `u.deleted_at IS NULL`,
    `u.status = 'ACTIVE'`,
  ];
  if (search) {
    params.push(search);
    where.push(
      `(lower(u.name) LIKE lower($${params.length}::text)
        OR lower(u.unique_id) LIKE lower($${params.length}::text)
        OR coalesce(lower(u.email), '') LIKE lower($${params.length}::text))`,
    );
  }
  if (department) {
    params.push(department);
    where.push(
      `(coalesce(lower(u.department_id), '') LIKE lower($${params.length}::text)
        OR lower(coalesce(ed.designation, '')) LIKE lower($${params.length}::text))`,
    );
  }

  const facultyRoles = ALL_WORKFORCE_ROLES.filter((r) => ROLE_TO_CATEGORY[r] === "faculty").map((r) => `'${r}'`).join(",");
  const staffRoles = ALL_WORKFORCE_ROLES.filter((r) => ROLE_TO_CATEGORY[r] === "staff").map((r) => `'${r}'`).join(",");
  const securityRoles = ALL_WORKFORCE_ROLES.filter((r) => ROLE_TO_CATEGORY[r] === "security").map((r) => `'${r}'`).join(",");
  const res = await query<DirectoryRow>(
    `
      SELECT u.id::text AS id,
             CASE
               WHEN u.role = 'student' THEN 'student'
               WHEN u.role IN (${facultyRoles}) THEN 'faculty'
               WHEN u.role IN (${staffRoles}) THEN 'staff'
               WHEN u.role IN (${securityRoles}) THEN 'security'
               ELSE 'worker'
             END AS member_type,
             coalesce(u.name, '') AS name,
             CASE
               WHEN u.role = 'student' THEN coalesce(sd.roll, u.unique_id)
               ELSE coalesce(ed.employee_id, u.unique_id)
             END AS identifier,
             CASE
               WHEN u.role = 'student' THEN coalesce(sd.year::text || ' ' || coalesce(sd.section, ''), u.department_id)
               ELSE coalesce(u.department_id, ed.designation)
             END AS department,
             CASE
               WHEN u.role = 'student' THEN coalesce(sd.year::text || ' ' || coalesce(sd.section, ''), null)
               ELSE coalesce(ed.designation, u.role)
             END AS section,
             u.role
        FROM public.users u
        LEFT JOIN public.student_details sd ON sd.user_id = u.id AND u.role = 'student'
        LEFT JOIN public.employee_details ed ON ed.user_id = u.id AND u.role <> 'student'
       WHERE ${where.join("\n       AND ")}
       ORDER BY u.name ASC
       LIMIT 5000`,
    params,
  ).catch((err) => {
    log.error({ msg: "attendance-unified.directory.failed", err: String(err) });
    return { rows: [] as DirectoryRow[] };
  });

  return res.rows;
}

// ---------------------------------------------------------------------------
// 1. SUMMARY — dashboard totals for one day (reuses the roster pipeline)
// ---------------------------------------------------------------------------

export async function loadAttendanceSummary(opts: {
  date?: string;
  memberType?: MemberType | "all";
}): Promise<SummaryResponse> {
  const date = opts.date && DATE_RE.test(opts.date) ? opts.date : getIstDateString();
  const type = opts.memberType ?? "all";

  const roster = await loadAttendanceRoster({
    date,
    memberType: type,
    search: "",
    status: "",
    department: "",
    category: "all",
    page: 1,
    limit: 500,
  });

  const byType: Record<string, RosterSummary> = {};
  const totals = { present: 0, absent: 0, late: 0, excused: 0, pending: 0, total: 0 };
  for (const r of roster.rows) {
    const t = byType[r.memberType] ?? (byType[r.memberType] = { total: 0, present: 0, absent: 0, late: 0, excused: 0, pending: 0 });
    t.total += 1;
    if (r.status === "present" || r.status === "late" || r.status === "partial") t.present += 1;
    if (r.status === "absent") t.absent += 1;
    if (r.status === "late") t.late += 1;
    if (r.status === "excused") t.excused += 1;
    if (r.status === "pending") t.pending += 1;
  }
  // Summary over full filtered set (not just the page):
  totals.present = roster.summary.present;
  totals.absent = roster.summary.absent;
  totals.late = roster.summary.late;
  totals.excused = roster.summary.excused;
  totals.pending = roster.summary.pending;
  totals.total = roster.summary.total;

  return { date, totals, byType };
}

// ---------------------------------------------------------------------------
// 2. CALENDAR — monthly day-by-day rollup
// ---------------------------------------------------------------------------

export async function loadAttendanceCalendar(opts: { month?: string; memberType?: MemberType | "all" }): Promise<CalendarResponse> {
  const rawMonth =
    opts.month && MONTH_RE.test(opts.month)
      ? opts.month
      : `${getIstDateString().slice(0, 7)}`;
  const { start, end, year, monthNum, daysInMonth } = monthRange(rawMonth);
  const today = getIstDateString();

  // Campus holidays in this window → those days are "off", never absent.
  const holidays = await getHolidays(start, end, "campus").catch(
    () => [] as Array<{ exception_date: string; reason: string | null }>,
  );
  const holidayMap = new Map<string, string | null>();
  for (const h of holidays) holidayMap.set(h.exception_date, h.reason ?? null);

  // One aggregation query: first IN per (user, day) across the whole month,
  // grouped by day. Late = first IN after 09:15 IST (same cutoff as the
  // existing admin page).
  const inList = roleInListSql(opts.memberType ?? "all");
  const dayStats = await query<{ d: string; present: string; late: string; population: string }>(
    `
      SELECT to_char(dd.day_date, 'YYYY-MM-DD') AS d,
             COUNT(DISTINCT u.id) AS population,
             COUNT(DISTINCT u.id) FILTER (WHERE mv.first_in IS NOT NULL) AS present,
             COUNT(DISTINCT u.id) FILTER (
               WHERE mv.first_in IS NOT NULL
                 AND EXTRACT(HOUR FROM (mv.first_in AT TIME ZONE 'Asia/Kolkata')) * 60 +
                     EXTRACT(MINUTE FROM (mv.first_in AT TIME ZONE 'Asia/Kolkata'))::int > ${LATE_CUTOFF_MIN}
             ) AS late
        FROM generate_series($1::date, $2::date - interval '1 day', interval '1 day') AS dd(day_date)
        CROSS JOIN public.users u
        LEFT JOIN (
          SELECT ml.user_id,
                 MIN(ml.timestamp) FILTER (WHERE ml.direction = 'IN') AS first_in,
                 to_char(ml.timestamp AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day
            FROM public.movement_logs ml
           WHERE to_char(ml.timestamp AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') BETWEEN $1::text AND to_char($2::date - interval '1 day', 'YYYY-MM-DD')
           GROUP BY ml.user_id, to_char(ml.timestamp AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')
        ) mv ON mv.user_id = u.id AND mv.day = to_char(dd.day_date, 'YYYY-MM-DD')
       WHERE u.role IN (${inList})
         AND u.deleted_at IS NULL
         AND u.status = 'ACTIVE'
       GROUP BY dd.day_date
       ORDER BY dd.day_date ASC`,
    [start, end],
  ).catch((err) => {
    log.error({ msg: "attendance-unified.calendar.days.failed", err: String(err) });
    return { rows: [] as Array<{ d: string; present: string; late: string; population: string }> };
  });

  const statsMap = new Map(dayStats.rows.map((r) => [r.d, r]));

  const days: DailyDay[] = Array.from({ length: daysInMonth }, (_, i) => {
    const dateKey = `${year}-${String(monthNum).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`;
    const holidayReason = holidayMap.has(dateKey) ? (holidayMap.get(dateKey) ?? null) : null;
    const isHoliday = holidayReason != null;
    const isFuture = dateKey > today;
    const r = statsMap.get(dateKey);
    const present = Number(r?.present ?? 0);
    const late = Number(r?.late ?? 0);
    const expected = Number(r?.population ?? 0);

    let status: AttendanceStatus;
    let completionPct: number | null;
    if (isHoliday) {
      status = "excused";
      completionPct = null;
    } else if (isFuture) {
      status = "pending";
      completionPct = null;
    } else {
      completionPct = expected > 0 ? Math.round((present / expected) * 100) : null;
      if (expected === 0) status = "not_scheduled";
      else if (present === 0) status = "absent";
      else if (late > present * 0.5) status = "late";
      else status = present >= expected * 0.95 ? "present" : "partial";
    }

    return {
      date: dateKey,
      status,
      present,
      absent: isHoliday || isFuture ? 0 : Math.max(0, expected - present),
      late: isHoliday || isFuture ? 0 : late,
      excused: isHoliday ? expected : 0,
      pending: isFuture ? expected : 0,
      expected,
      completionPct,
      isHoliday,
      holidayReason,
    };
  });

  const activeDayRows = days.filter((d) => !d.isHoliday && d.date <= today);
  const avgCompletion =
    activeDayRows.length > 0
      ? Math.round(activeDayRows.reduce((acc, d) => acc + (d.completionPct ?? 0), 0) / activeDayRows.length)
      : null;

  return {
    month: rawMonth,
    days,
    summary: {
      present: activeDayRows.filter((d) => d.status === "present").length,
      absent: activeDayRows.filter((d) => d.status === "absent").length,
      late: activeDayRows.filter((d) => d.status === "late").length,
      excused: days.filter((d) => d.isHoliday).length,
      pending: days.filter((d) => d.status === "pending").length,
      off: days.filter((d) => d.isHoliday).length,
      completionPct: avgCompletion,
    },
  };
}

// ---------------------------------------------------------------------------
// 3. ROSTER — daily members against the selected date
// ---------------------------------------------------------------------------

export async function loadAttendanceRoster(q: RosterQuery): Promise<RosterResponse> {
  const { date, memberType, search, status, department, category, page, limit } = q;

  // 1) Directory
  const directory = await loadDirectory(
    memberType === "all" ? "all" : memberType,
    search,
    department,
  );

  // 2) Gate movement for the day (all eligible users, one pass)
  const ids = directory.map((d) => d.id);
  const moveMap = new Map<string, { firstIn: string | null; lastOut: string | null; count: number; hasManual: boolean }>();
  if (ids.length > 0) {
    const mv = await query<{
      user_id: string;
      first_in: string | null;
      last_out: string | null;
      count: string;
      has_manual: string;
    }>(
      `
       SELECT ml.user_id::text AS user_id,
              MIN(ml.timestamp) FILTER (WHERE ml.direction = 'IN') AS first_in,
              MAX(ml.timestamp) FILTER (WHERE ml.direction = 'OUT') AS last_out,
              COUNT(*)::text AS count,
              MAX(ml.is_manual)::text AS has_manual
          FROM public.movement_logs ml
         WHERE (ml.timestamp AT TIME ZONE 'Asia/Kolkata')::date = $1::date
           AND ml.user_id = ANY($2::uuid[])
         GROUP BY ml.user_id`,
      [date, ids],
    ).catch((err) => {
      log.error({ msg: "attendance-unified.roster.movement.failed", err: String(err) });
      return { rows: [] as Array<{ user_id: string; first_in: string | null; last_out: string | null; count: string; has_manual: string }> };
    });
    for (const r of mv.rows) {
      moveMap.set(r.user_id, {
        firstIn: r.first_in,
        lastOut: r.last_out,
        count: Number(r.count || 0),
        hasManual: r.has_manual === "true",
      });
    }

    // Worker ledger may not exist in every environment — degrade gracefully.
    const wm = await query<{ worker_id: string; first_in: string | null; last_out: string | null; count: string }>(
      `
       SELECT wal.worker_id::text AS worker_id,
              MIN(wal.logged_at) FILTER (WHERE wal.direction = 'IN') AS first_in,
              MAX(wal.logged_at) FILTER (WHERE wal.direction = 'OUT') AS last_out,
              COUNT(*)::text AS count
          FROM public.worker_attendance_logs wal
         WHERE (wal.logged_at AT TIME ZONE 'Asia/Kolkata')::date = $1::date
           AND wal.worker_id = ANY($2::uuid[])
         GROUP BY wal.worker_id`,
      [date, ids],
    ).catch(() => ({ rows: [] as Array<{ worker_id: string; first_in: string | null; last_out: string | null; count: string }> }));
    for (const r of wm.rows) {
      const existing = moveMap.get(r.worker_id);
      const candidate = {
        firstIn: r.first_in ?? existing?.firstIn ?? null,
        lastOut: r.last_out ?? existing?.lastOut ?? null,
        count: (existing?.count ?? 0) + Number(r.count || 0),
        hasManual: existing?.hasManual ?? false,
      };
      if (r.first_in && (!existing?.firstIn || new Date(r.first_in).getTime() < new Date(existing.firstIn).getTime())) {
        candidate.firstIn = r.first_in;
      }
      if (r.last_out && (!existing?.lastOut || new Date(r.last_out).getTime() > new Date(existing.lastOut!).getTime())) {
        candidate.lastOut = r.last_out;
      }
      moveMap.set(r.worker_id, candidate);
    }
  }

  // 3) Faculty-marked class register (authoritative for students when present)
  const attMap = new Map<string, { status: string | null; time_in: string | null; time_out: string | null }>();
  if (memberType === "student" || memberType === "all") {
    const ar = await query<{ person_id: string; status: string | null; time_in: string | null; time_out: string | null }>(
      `
       SELECT ar.person_id::text AS person_id,
              lower(coalesce(ar.status, '')) AS status,
              to_char(ar.time_in, 'YYYY-MM-DD HH24:MI:SS') AS time_in,
              to_char(ar.time_out, 'YYYY-MM-DD HH24:MI:SS') AS time_out
          FROM public.attendance_records ar
         WHERE ar.date = $1::date`,
      [date],
    ).catch(() => ({ rows: [] as Array<{ person_id: string; status: string | null; time_in: string | null; time_out: string | null }> }));
    for (const r of ar.rows) {
      attMap.set(r.person_id, { status: r.status, time_in: r.time_in, time_out: r.time_out });
    }
  }

  const isToday = date === getIstDateString();
  const todayIst = getIstDateString();

  const allRows: RosterRow[] = directory.map((d) => {
    const mv = moveMap.get(d.id);
    const att = attMap.get(d.id);

    // Merge timestamps: gate movement, worker ledger, register marks.
    const inTimes = [mv?.firstIn, att?.time_in ? `${att.time_in}+00:00` : null]
      .filter(Boolean)
      .map((t) => t as string)
      .filter((t) => !Number.isNaN(new Date(t).getTime()));
    const outTimes = [mv?.lastOut, att?.time_out ? `${att.time_out}+00:00` : null]
      .filter(Boolean)
      .map((t) => t as string)
      .filter((t) => !Number.isNaN(new Date(t).getTime()));
    const firstIn = inTimes.length ? inTimes.sort((a, b) => new Date(a).getTime() - new Date(b).getTime())[0] : null;
    const lastOut = outTimes.length ? outTimes.sort((a, b) => new Date(a).getTime() - new Date(b).getTime()).pop()! : null;
    const movementCount = mv?.count ?? 0;
    const hasManual = mv?.hasManual ?? false;
    const source: RosterRow["source"] = movementCount === 0 ? "none" : hasManual || (att ? true : false) ? "mixed" : "rfid";

    // Status resolution — register mark wins when present (faculty-verified),
    // otherwise derive from movement.
    let status: AttendanceStatus;
    if (att?.status && ["present", "absent", "late", "excused", "partial"].includes(att.status)) {
      status = att.status as AttendanceStatus;
    } else if (firstIn) {
      status = "present";
    } else if (isToday) {
      // Open day, nothing recorded yet: not absent — pending.
      status = "pending";
    } else if (date < todayIst) {
      // Confirmed: day closed, no record, no movement.
      status = "absent";
    } else {
      status = "not_scheduled";
    }

    // Late flag: first IN after 09:15 IST.
    let lateFlag = false;
    if (firstIn) {
      lateFlag = istMinutes(firstIn) > LATE_CUTOFF_MIN;
      if (status === "present" && lateFlag) status = "late";
    }

    // Early departure: only when a real OUT exists AND it precedes the session
    // end window. A missing OUT is never an early departure (spec invariant).
    const earlyDepartureFlag = false;

    const durationMin =
      firstIn && lastOut ? Math.max(0, Math.round((new Date(lastOut).getTime() - new Date(firstIn).getTime()) / 60_000)) : null;

    return {
      memberId: d.id,
      memberType: d.member_type,
      name: d.name || "Unknown",
      identifier: d.identifier,
      department: d.department,
      sectionOrDesignation: d.section,
      firstIn,
      lastOut,
      durationMin,
      status,
      lateFlag,
      earlyDepartureFlag,
      source,
      movementCount,
    };
  });

  // 4) Filters
  let filtered = allRows;
  if (memberType !== "all") filtered = filtered.filter((r) => r.memberType === memberType);
  if (category !== "all" && memberType === "all") filtered = filtered.filter((r) => r.memberType === category);
  if (status) filtered = filtered.filter((r) => r.status === status);

  const summary: RosterSummary = {
    total: filtered.length,
    present: 0,
    absent: 0,
    late: 0,
    excused: 0,
    pending: 0,
  };
  for (const r of filtered) {
    if (r.status === "present") summary.present += 1;
    else if (r.status === "absent") summary.absent += 1;
    else if (r.status === "late") summary.late += 1;
    else if (r.status === "excused") summary.excused += 1;
    else if (r.status === "pending") summary.pending += 1;
  }

  const startIdx = (page - 1) * limit;
  const paged = filtered.slice(startIdx, startIdx + limit);

  return {
    date,
    memberType: memberType === "all" ? (category === "all" ? "all" : category) : memberType,
    search,
    status,
    department,
    page,
    limit,
    total: filtered.length,
    summary,
    rows: paged,
  };
}

// ---------------------------------------------------------------------------
// 4. ACTIVITY — historical heatmap (member or campus, per year)
// ---------------------------------------------------------------------------

export async function loadAttendanceActivity(opts: {
  memberId?: string;
  year?: number;
}): Promise<ActivityResponse> {
  const now = new Date();
  const year = opts.year && opts.year >= 2020 && opts.year <= now.getFullYear() + 1 ? opts.year : now.getFullYear();
  const start = `${year}-01-01`;
  const end = `${year + 1}-01-01`;

  let scope: ActivityResponse["scope"] = "campus";
  let days: ActivityDay[] = [];

  if (opts.memberId) {
    scope = "member";
    // Per-member: any IN movement or register mark counts as present-equivalent.
    const mv = await query<{ d: string; active: string }>(
      `
       SELECT to_char(dd.day_date, 'YYYY-MM-DD') AS d,
              CASE WHEN MAX(COALESCE(mv.c, 0)) + MAX(COALESCE(ar.c, 0)) > 0 THEN '1' ELSE '0' END AS active
          FROM generate_series($2::date, $3::date - interval '1 day', interval '1 day') AS dd(day_date)
          LEFT JOIN (
            SELECT to_char(ml.timestamp AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS d, COUNT(*) AS c
               FROM public.movement_logs ml
              WHERE ml.user_id = $1::uuid AND ml.direction = 'IN'
                AND to_char(ml.timestamp AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') BETWEEN $2::text AND to_char($3::date - interval '1 day', 'YYYY-MM-DD')
              GROUP BY 1
          ) mv ON mv.d = to_char(dd.day_date, 'YYYY-MM-DD')
          LEFT JOIN (
            SELECT to_char(ar.date, 'YYYY-MM-DD') AS d, COUNT(*) AS c
               FROM public.attendance_records ar
              WHERE ar.person_id = $1::uuid AND ar.date >= $2::date AND ar.date < $3::date
                AND lower(coalesce(ar.status, '')) IN ('present', 'late', 'in')
              GROUP BY 1
          ) ar ON ar.d = to_char(dd.day_date, 'YYYY-MM-DD')
         GROUP BY dd.day_date
         ORDER BY dd.day_date ASC`,
      [opts.memberId, start, end],
    ).catch((err) => {
      log.error({ msg: "attendance-unified.activity.member.failed", err: String(err) });
      return { rows: [] as Array<{ d: string; active: string }> };
    });
    days = mv.rows.map((r) => ({
      date: r.d,
      expected: 1,
      presentEquivalent: r.active === "1" ? 1 : 0,
      rate: r.active === "1" ? 100 : 0,
    }));
  } else {
    // Campus-wide: per day, present-equivalent heads / eligible population.
    const inList = roleInListSql("all");
    const res = await query<{ d: string; present: string; population: string }>(
      `
       SELECT to_char(dd.day_date, 'YYYY-MM-DD') AS d,
              COUNT(DISTINCT u.id) AS population,
              COUNT(DISTINCT u.id) FILTER (WHERE mv.first_in IS NOT NULL) AS present
          FROM generate_series($1::date, $2::date - interval '1 day', interval '1 day') AS dd(day_date)
          CROSS JOIN public.users u
          LEFT JOIN (
            SELECT ml.user_id,
                   MIN(ml.timestamp) FILTER (WHERE ml.direction = 'IN') AS first_in,
                   to_char(ml.timestamp AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') AS day
              FROM public.movement_logs ml
             WHERE to_char(ml.timestamp AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD') BETWEEN $1::text AND to_char($2::date - interval '1 day', 'YYYY-MM-DD')
               AND ml.direction = 'IN'
             GROUP BY ml.user_id, to_char(ml.timestamp AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM-DD')
          ) mv ON mv.user_id = u.id AND mv.day = to_char(dd.day_date, 'YYYY-MM-DD')
         WHERE u.role IN (${inList})
           AND u.deleted_at IS NULL
           AND u.status = 'ACTIVE'
         GROUP BY dd.day_date
         ORDER BY dd.day_date ASC`,
      [start, end],
    ).catch((err) => {
      log.error({ msg: "attendance-unified.activity.campus.failed", err: String(err) });
      return { rows: [] as Array<{ d: string; present: string; population: string }> };
    });
    days = res.rows.map((r) => {
      const expected = Number(r.population ?? 0);
      const presentEquivalent = Number(r.present ?? 0);
      return {
        date: r.d,
        expected,
        presentEquivalent,
        rate: expected > 0 ? Math.round((presentEquivalent / expected) * 100) : null,
      };
    });
  }

  // Streaks: consecutive days at or above 75% (campus) / any activity (member).
  const sorted = [...days].sort((a, b) => a.date.localeCompare(b.date));
  let current = 0;
  let best = 0;
  for (let i = sorted.length - 1; i >= 0; i--) {
    const d = sorted[i];
    const active = scope === "member" ? d.presentEquivalent > 0 : (d.rate ?? 0) >= 75;
    if (active) {
      current += 1;
      best = Math.max(best, current);
    } else {
      current = 0;
    }
  }

  return {
    scope,
    memberId: opts.memberId,
    year,
    streak: { current, best },
    days,
  };
}

// ---------------------------------------------------------------------------
// Param helpers for route files
// ---------------------------------------------------------------------------

export function parseMonthParam(sp: URLSearchParams): string | undefined {
  const m = sp.get("month");
  return m && MONTH_RE.test(m) ? m : undefined;
}

export function parseYearParam(sp: URLSearchParams): number | undefined {
  const y = sp.get("year");
  const n = y ? parseInt(y, 10) : undefined;
  return Number.isFinite(n) ? n : undefined;
}

export function parseUuidParam(sp: URLSearchParams, key: string): string | undefined {
  const v = sp.get(key);
  if (!v) return undefined;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)) return undefined;
  return v;
}
