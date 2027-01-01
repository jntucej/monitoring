// src/server/services/class-attendance-periods.ts
//
// Per-period, per-student class register backing the class-rep attendance
// flow. See migration 20281231000002_class_attendance_periods.sql for the
// table + confirmation policy.
//
// Designed to be the single entry point for marking a class period, confirming
// pending (CR) rows, and producing the principal/staff report + CSV export.
// Pure-ish helpers are exported for unit testing.

import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

export type AttendanceStatus = "present" | "absent" | "late" | "excused";

export interface MarkEntry {
  personId: string;
  status: AttendanceStatus;
  note?: string | null;
}

export interface MarkResultEntry {
  personId: string;
  status: AttendanceStatus;
  confirmation: "confirmed" | "pending";
}

export interface MarkResult {
  classId: string;
  date: string;
  periodNo: number;
  source: "faculty" | "cr";
  recorded: number;
  pending: number;
  autoConfirmed: boolean;
  entries: MarkResultEntry[];
}

export interface RepBinding {
  type: "CR" | "ICR";
  constituency: string | null;
}

export interface RosterStudent {
  id: string;
  name: string;
  roll: string | null;
}

export interface ReportEntry {
  personId: string;
  name: string;
  roll: string | null;
  status: AttendanceStatus;
  note: string | null;
  confirmed: boolean;
  recordedBy: string | null;
}

export interface ReportPeriod {
  classId: string;
  className: string;
  classTeacherId: string | null;
  teacherName: string | null;
  subject: string | null;
  hall: string | null;
  crId: string | null;
  crName: string | null;
  date: string;
  periodNo: number;
  startTime: string | null;
  endTime: string | null;
  enrolled: number;
  present: number;
  absent: number;
  late: number;
  excused: number;
  pending: number;
  taken: boolean;
  source: "faculty" | "cr" | null;
  recordedBy: string | null;
  confirmedBy: string | null;
  entries: ReportEntry[];
}

export interface Report {
  dateFrom: string;
  dateTo: string;
  classId: string | null;
  periods: ReportPeriod[];
}

const VALID_STATUSES: AttendanceStatus[] = ["present", "absent", "late", "excused"];
const FACULTY_ROLES = new Set([
  "faculty",
  "hod",
  "vice_principal",
  "principal",
  "admin",
  "sysadmin",
]);

function isoDow(dateStr: string): number {
  // class_periods.day_of_week is ISO 1=Mon..7=Sun. Parse as a calendar date
  // (no timezone offset) so the weekday is the calendar date's weekday.
  const jsDay = new Date(dateStr + "T00:00:00Z").getUTCDay(); // 0=Sun..6=Sat
  return ((jsDay + 6) % 7) + 1;
}

function todayIst(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

export async function getRepClasses(userId: string): Promise<Map<string, RepBinding>> {
  const { rows } = await query<{
    scope_id: string;
    representative_type: string;
    constituency: string | null;
  }>(
    `SELECT scope_id, representative_type, constituency
       FROM public.student_representatives
      WHERE student_id = $1
        AND scope_type = 'class'
        AND status = 'active'
        AND valid_from <= CURRENT_DATE
        AND valid_to >= CURRENT_DATE`,
    [userId],
  );
  const out = new Map<string, RepBinding>();
  for (const r of rows ?? []) {
    const type = r.representative_type === "ICR" ? "ICR" : "CR";
    out.set(String(r.scope_id), { type, constituency: r.constituency });
  }
  return out;
}

export async function resolveClassMeta(classId: string): Promise<{
  id: string;
  name: string | null;
  departmentId: string | null;
  classTeacherId: string | null;
} | null> {
  const { rows } = await query<{
    id: string;
    name: string | null;
    department_id: string | null;
    class_teacher_id: string | null;
  }>(`SELECT id, name, department_id, class_teacher_id FROM public.classes WHERE id = $1`, [classId]);
  if (!rows?.length) return null;
  return {
    id: rows[0].id,
    name: rows[0].name,
    departmentId: rows[0].department_id,
    classTeacherId: rows[0].class_teacher_id,
  };
}

export async function resolveRoster(classId: string): Promise<RosterStudent[]> {
  const meta = await resolveClassMeta(classId);
  if (!meta?.departmentId) return [];
  const { rows } = await query<{ id: string; name: string; roll: string | null }>(
    `SELECT u.id, u.name, sd.roll
       FROM public.users u
       JOIN public.student_details sd ON sd.user_id = u.id
      WHERE u.department_id = $1
        AND u.role = 'student'
        AND u.is_active = TRUE
      ORDER BY u.name`,
    [meta.departmentId],
  );
  return (rows ?? []).map((r) => ({ id: r.id, name: r.name, roll: r.roll ?? null }));
}

export async function checkPeriodScheduled(
  classId: string,
  date: string,
  periodNo: number,
): Promise<{ hasTimetable: boolean; scheduled: boolean }> {
  const dow = isoDow(date);
  const { rows: anyRows } = await query(
    `SELECT 1 FROM public.class_periods WHERE class_id = $1 AND day_of_week = $2 LIMIT 1`,
    [classId, dow],
  );
  if (!anyRows?.length) return { hasTimetable: false, scheduled: true };
  const { rows: exactRows } = await query(
    `SELECT 1 FROM public.class_periods WHERE class_id = $1 AND day_of_week = $2 AND period_no = $3 LIMIT 1`,
    [classId, dow, periodNo],
  );
  return { hasTimetable: true, scheduled: exactRows.length > 0 };
}

export async function markPeriod(params: {
  actor: AuthContext;
  classId: string;
  date: string;
  periodNo: number;
  entries: MarkEntry[];
  csv?: string | null;
}): Promise<MarkResult> {
  const { actor, classId, date, periodNo } = params;

  if (!classId) throw new Error("CLASS_ID_REQUIRED");
  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("INVALID_DATE");
  if (!Number.isInteger(periodNo) || periodNo < 1) throw new Error("INVALID_PERIOD");
  if (date > todayIst()) throw new Error("FUTURE_DATE");

  let entries = params.entries ?? [];
  if (params.csv) {
    const parsed = parseCsv(params.csv);
    entries = entries.concat(parsed);
  }
  if (!entries.length) throw new Error("NO_ENTRIES");

  const meta = await resolveClassMeta(classId);
  if (!meta) throw new Error("CLASS_NOT_FOUND");

  // Authorization + confirmation policy.
  let repType: "CR" | "ICR" | null = null;
  const role = actor.role;
  if (role === "student") {
    const reps = await getRepClasses(actor.userId);
    const rep = reps.get(classId);
    if (!rep) throw new Error("NOT_CLASS_REP");
    repType = rep.type;
  } else if (!FACULTY_ROLES.has(role)) {
    throw new Error("FORBIDDEN");
  }

  const sched = await checkPeriodScheduled(classId, date, periodNo);
  if (sched.hasTimetable && !sched.scheduled) throw new Error("PERIOD_NOT_SCHEDULED");

  const roster = await resolveRoster(classId);
  const rosterIds = new Set(roster.map((r) => r.id));
  for (const e of entries) {
    if (!e.personId || !rosterIds.has(e.personId)) throw new Error("INVALID_STUDENT:" + e.personId);
    if (!VALID_STATUSES.includes(e.status)) throw new Error("INVALID_STATUS:" + e.status);
  }

  const autoConfirm = role !== "student" || repType === "CR";
  const source: "faculty" | "cr" = role === "student" ? "cr" : "faculty";
  const recordedBy = actor.userId;
  const confirmedBy = autoConfirm ? recordedBy : null;
  const confirmedAt = autoConfirm ? new Date().toISOString() : null;

  const resultEntries: MarkResultEntry[] = [];
  let pendingCount = 0;
  for (const e of entries) {
    await query(
      `INSERT INTO public.class_attendance_periods
         (class_id, attendance_date, period_no, person_id, status, note, source, recorded_by, confirmed_by, confirmed_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (class_id, attendance_date, period_no, person_id) DO UPDATE SET
         status = EXCLUDED.status,
         note = EXCLUDED.note,
         source = EXCLUDED.source,
         recorded_by = EXCLUDED.recorded_by,
         confirmed_by = EXCLUDED.confirmed_by,
         confirmed_at = EXCLUDED.confirmed_at,
         updated_at = NOW()`,
      [
        classId,
        date,
        periodNo,
        e.personId,
        e.status,
        e.note ?? null,
        source,
        recordedBy,
        confirmedBy,
        confirmedAt,
      ],
    );
    const confirmation: "confirmed" | "pending" = autoConfirm ? "confirmed" : "pending";
    if (confirmation === "pending") pendingCount++;
    resultEntries.push({ personId: e.personId, status: e.status, confirmation });
  }

  return {
    classId,
    date,
    periodNo,
    source,
    recorded: entries.length,
    pending: pendingCount,
    autoConfirmed: autoConfirm,
    entries: resultEntries,
  };
}

export function parseCsv(csv: string): MarkEntry[] {
  const lines = csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  // Header optional
  const first = lines[0].toLowerCase();
  const hasHeader = first.includes("personid") || first.includes("person_id") || first.includes("status");
  const dataLines = hasHeader ? lines.slice(1) : lines;
  const out: MarkEntry[] = [];
  for (const line of dataLines) {
    const cols = line.split(",").map((c) => c.trim());
    // personId,status,note
    const personId = cols[0];
    const status = (cols[1] ?? "").toLowerCase() as AttendanceStatus;
    const note = cols.slice(2).join(",").trim() || null;
    if (!personId) continue;
    out.push({ personId, status, note });
  }
  return out;
}

export async function confirmPending(params: {
  actor: AuthContext;
  classId: string;
  date: string;
  periodNo: number;
  entryIds?: string[];
}): Promise<{ confirmed: number }> {
  const { actor, classId, date, periodNo } = params;
  const role = actor.role;
  const isFacultyish = FACULTY_ROLES.has(role);
  const meta = await resolveClassMeta(classId);
  if (!meta) throw new Error("CLASS_NOT_FOUND");
  if (!isFacultyish && meta.classTeacherId !== actor.userId) throw new Error("FORBIDDEN");

  const ids = params.entryIds?.filter(Boolean) ?? [];
  const { rowCount } = await query(
    `UPDATE public.class_attendance_periods
        SET confirmed_by = $1, confirmed_at = NOW(), updated_at = NOW()
      WHERE class_id = $2
        AND attendance_date = $3
        AND period_no = $4
        AND confirmed_by IS NULL
        AND ($5::int = 0 OR id = ANY($6::uuid[]))`,
    [actor.userId, classId, date, periodNo, ids.length, ids.length ? ids : null],
  );
  return { confirmed: rowCount ?? 0 };
}

export async function buildReport(params: {
  dateFrom: string;
  dateTo: string;
  classId?: string | null;
}): Promise<Report> {
  const { dateFrom, dateTo } = params;
  if (!dateFrom || !dateTo) throw new Error("DATE_RANGE_REQUIRED");
  if (dateFrom > dateTo) throw new Error("INVALID_RANGE");

  // Cap range to 30 days to avoid runaway queries.
  const start = new Date(dateFrom + "T00:00:00Z");
  const end = new Date(dateTo + "T00:00:00Z");
  const days = Math.round((end.getTime() - start.getTime()) / 86400000) + 1;
  if (days > 30) throw new Error("RANGE_TOO_LARGE");

  // Scheduled class-periods in the range (from class_periods timetable).
  const classFilter = params.classId ? "AND cp.class_id = $3" : "";
  const paramsArr: unknown[] = [dateFrom, dateTo];
  if (params.classId) paramsArr.push(params.classId);

  // We'll iterate dates and query per date to keep the schedule join simple.
  const periods: ReportPeriod[] = [];

  // Collect all scheduled class-periods across the range.
  const { rows: schedRows } = await query<{
    class_id: string;
    class_name: string | null;
    class_teacher_id: string | null;
    teacher_name: string | null;
    subject_code: string | null;
    subject_label: string | null;
    hall: string | null;
    period_no: number;
    day_of_week: number;
    start_time: string;
    end_time: string;
  }>(
    `SELECT cp.class_id, c.name AS class_name, c.class_teacher_id,
            cp.faculty_id, cp.hall,
            sa.subject_code, sj.label AS subject_label,
            u.name AS teacher_name,
            cp.period_no, cp.day_of_week, cp.start_time, cp.end_time
       FROM public.class_periods cp
       JOIN public.classes c ON c.id = cp.class_id
       LEFT JOIN public.users u ON u.id = COALESCE(cp.faculty_id, c.class_teacher_id)
       LEFT JOIN LATERAL (
         SELECT sa.subject_code
           FROM public.faculty_assignments sa
          WHERE sa.class_id = cp.class_id
            AND sa.faculty_id = COALESCE(cp.faculty_id, c.class_teacher_id)
          LIMIT 1
       ) sa ON true
       LEFT JOIN public.subjects sj ON sj.code = sa.subject_code
      WHERE 1=1 ${classFilter}
      ORDER BY cp.class_id, cp.period_no`,
    paramsArr,
  );

  // Marked rows in the range.
  const markParams: unknown[] = [dateFrom, dateTo];
  let markFilter = "";
  if (params.classId) {
    markParams.push(params.classId);
    markFilter = "AND cap.class_id = $3";
  }
  const { rows: markRows } = await query<{
    id: string;
    class_id: string;
    attendance_date: string;
    period_no: number;
    person_id: string;
    status: AttendanceStatus;
    note: string | null;
    source: "faculty" | "cr";
    recorded_by: string | null;
    confirmed_by: string | null;
    person_name: string;
    person_roll: string | null;
  }>(
    `SELECT cap.id, cap.class_id, cap.attendance_date, cap.period_no, cap.person_id,
            cap.status, cap.note, cap.source, cap.recorded_by, cap.confirmed_by,
            u.name AS person_name, sd.roll AS person_roll
       FROM public.class_attendance_periods cap
       JOIN public.users u ON u.id = cap.person_id
       LEFT JOIN public.student_details sd ON sd.user_id = cap.person_id
      WHERE cap.attendance_date BETWEEN $1 AND $2 ${markFilter}
      ORDER BY cap.class_id, cap.attendance_date, cap.period_no, u.name`,
    markParams,
  );

  // Index marked rows by (classId|date|periodNo).
  const markedByKey = new Map<string, typeof markRows>();
  for (const r of markRows ?? []) {
    const key = `${r.class_id}|${r.attendance_date}|${r.period_no}`;
    if (!markedByKey.has(key)) markedByKey.set(key, []);
    markedByKey.get(key)!.push(r);
  }

  // Enumerate dates.
  const dates: string[] = [];
  const cur = new Date(start);
  while (cur <= end) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }

  for (const date of dates) {
    const dow = isoDow(date);
    // scheduled class-periods for this weekday
    const scheduled = (schedRows ?? []).filter((s) => s.day_of_week === dow);
    // apply class filter already in schedRows via params
    for (const s of scheduled) {
      const key = `${s.class_id}|${date}|${s.period_no}`;
      const marks = markedByKey.get(key) ?? [];
      const enrolled = await rosterCount(s.class_id);
      const present = marks.filter((m) => m.status === "present").length;
      const absent = marks.filter((m) => m.status === "absent").length;
      const late = marks.filter((m) => m.status === "late").length;
      const excused = marks.filter((m) => m.status === "excused").length;
      const pending = marks.filter((m) => m.confirmed_by === null && m.source === "cr").length;
      const taken = marks.length > 0;
      const source = taken ? (marks[0].source as "faculty" | "cr") : null;
      const recordedBy = taken ? (marks[0].recorded_by ?? null) : null;
      const confirmedBy = taken
        ? (marks.every((m) => m.confirmed_by) ? marks[0].confirmed_by : null)
        : null;

      periods.push({
        classId: s.class_id,
        className: s.class_name ?? s.class_id,
        classTeacherId: s.class_teacher_id,
        teacherName: s.teacher_name ?? null,
        subject: s.subject_label ?? null,
        hall: s.hall ?? null,
        crId: null,
        crName: null,
        date,
        periodNo: s.period_no,
        startTime: s.start_time ?? null,
        endTime: s.end_time ?? null,
        enrolled,
        present,
        absent,
        late,
        excused,
        pending,
        taken,
        source,
        recordedBy,
        confirmedBy,
        entries: marks.map((m) => ({
          personId: m.person_id,
          name: m.person_name,
          roll: m.person_roll,
          status: m.status,
          note: m.note,
          confirmed: m.confirmed_by !== null,
          recordedBy: m.recorded_by,
        })),
      });
    }
  }

  return { dateFrom, dateTo, classId: params.classId ?? null, periods };
}

async function rosterCount(classId: string): Promise<number> {
  const meta = await resolveClassMeta(classId);
  if (!meta?.departmentId) return 0;
  const { rows } = await query<{ c: string }>(
    `SELECT COUNT(*)::text AS c
       FROM public.users u
       JOIN public.student_details sd ON sd.user_id = u.id
      WHERE u.department_id = $1 AND u.role = 'student' AND u.is_active = TRUE`,
    [meta.departmentId],
  );
  return Number(rows?.[0]?.c ?? 0);
}

export function toCsv(report: Report): string {
  const header = [
    "date",
    "class_id",
    "class_name",
    "period",
    "start_time",
    "end_time",
    "student_id",
    "student_name",
    "roll",
    "status",
    "note",
    "confirmed",
    "source",
  ].join(",");
  const lines: string[] = [header];
  for (const p of report.periods) {
    if (p.entries.length === 0) {
      lines.push(
        [
          p.date,
          csvCell(p.classId),
          csvCell(p.className),
          p.periodNo,
          p.startTime ?? "",
          p.endTime ?? "",
          "",
          "",
          "",
          p.taken ? "no roster rows" : "not taken",
          "",
          p.confirmedBy ? "yes" : "no",
          p.source ?? "",
        ].join(","),
      );
      continue;
    }
    for (const e of p.entries) {
      lines.push(
        [
          p.date,
          csvCell(p.classId),
          csvCell(p.className),
          p.periodNo,
          p.startTime ?? "",
          p.endTime ?? "",
          csvCell(e.personId),
          csvCell(e.name),
          csvCell(e.roll ?? ""),
          e.status,
          csvCell(e.note ?? ""),
          e.confirmed ? "yes" : "no",
          p.source ?? "",
        ].join(","),
      );
    }
  }
  return lines.join("\n");
}

function csvCell(v: string): string {
  if (v == null) return "";
  const s = String(v);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function isFacultyRole(role: string): boolean {
  return FACULTY_ROLES.has(role);
}
