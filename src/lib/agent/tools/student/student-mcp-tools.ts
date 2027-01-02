// src/lib/agent/tools/student/student-mcp-tools.ts
// Student-first External MCP tool implementations.
//
// Every function is a read-only, self-scoped query over the authenticated
// student's OWN records. The caller's identity is auth.userId, resolved by the
// gateway; no tool accepts a student id or role from the MCP client.
//
// These functions deliberately return narrow DTOs. The broader internal
// read-tools payloads (hostel, mess, mentor, guardians, capabilities, raw
// query rows) are not forwarded to MCP clients.

import type { AuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";
import {
  getStudentAcademicStatusData,
  type AcademicSubjectDto,
  type StudentAcademicStatus,
} from "@/lib/student/academic-status";
import type { StudentAgentContext } from "@/lib/student/types";
import {
  getStudentAttendance,
  getStudentContext,
  getStudentExams,
  getStudentResults,
  getStudentTimetable,
} from "./read-tools";

type ReadOutcome<T> =
  | {
      ok: true;
      data: T;
      source: { module: string; retrievedAt: string };
    }
  | {
      ok: false;
      reason: string;
      message: string;
      source: { module: string; retrievedAt: string };
    };

function okResult<T>(module: string, data: T): ReadOutcome<T> {
  return {
    ok: true,
    data,
    source: { module, retrievedAt: new Date().toISOString() },
  };
}

function failResult(
  module: string,
  reason: string,
  message: string,
): ReadOutcome<never> {
  return {
    ok: false,
    reason,
    message,
    source: { module, retrievedAt: new Date().toISOString() },
  };
}

export interface StudentProfile {
  studentId: string;
  name: string | null;
  roll: string | null;
  email: string | null;
  department: string | null;
  departmentName: string | null;
  year: number | null;
  section: string | null;
  semester: string | null;
  course: string | null;
  branch: string | null;
  batch: string | null;
  regulation: string | null;
  studentType: string | null;
  entryType: string | null;
  isClassRepresentative: boolean;
  hasStudentDetails: boolean;
}

/**
 * Whitelist the profile fields exposed to an external MCP client. Deliberately
 * excludes hostel, mess, mentor, guardians, warden, capabilities, scope,
 * presence, uniqueId and resolution metadata.
 */
export function toSafeProfile(
  ctx: StudentAgentContext,
): StudentProfile {
  return {
    studentId: ctx.studentId,
    name: ctx.name,
    roll: ctx.roll,
    email: ctx.email,
    department: ctx.department,
    departmentName: ctx.departmentName,
    year: ctx.year,
    section: ctx.section,
    semester: ctx.semester,
    course: ctx.course,
    branch: ctx.branch,
    batch: ctx.batch,
    regulation: ctx.regulation,
    studentType: ctx.studentType as string | null,
    entryType: ctx.entryType as string | null,
    isClassRepresentative: ctx.isClassRepresentative,
    hasStudentDetails: ctx.hasStudentDetails,
  };
}

export interface SubjectSummary {
  key: string;
  classId: string;
  className: string;
  subjectCode: string;
  subjectName: string;
  totalUnits: number;
  completedUnits: number;
  completionPct: number | null;
  materialsCount: number;
  materialsUnassigned: number;
  nextTopic: string | null;
}

export function toSubjectSummary(
  subject: AcademicSubjectDto,
): SubjectSummary {
  return {
    key: subject.key,
    classId: subject.classId,
    className: subject.className,
    subjectCode: subject.subjectCode,
    subjectName: subject.subjectName,
    totalUnits: subject.totalUnits,
    completedUnits: subject.completedUnits,
    completionPct: subject.completionPct,
    materialsCount: subject.materialsCount,
    materialsUnassigned: subject.materialsUnassigned,
    nextTopic: subject.nextTopic,
  };
}

export interface StudentMaterial {
  id: string;
  title: string;
  kind: string;
  createdAt: string;
  facultyName: string | null;
  unitId: string | null;
  unitNo: number;
  unitTitle: string;
  subjectCode: string;
  subjectName: string;
  classId: string;
  className: string;
}

/**
 * Flatten published units and faculty-uploaded resources into a compact,
 * de-duplicated material list. Unpublished units/resources are never included
 * because the source status object only contains published data.
 */
export function flattenStudyMaterials(
  status: StudentAcademicStatus,
): StudentMaterial[] {
  const seen = new Set<string>();
  const materials: StudentMaterial[] = [];

  for (const subject of status.subjects) {
    for (const unit of subject.units) {
      for (const resource of unit.resources) {
        if (seen.has(resource.id)) continue;
        seen.add(resource.id);
        materials.push({
          id: resource.id,
          title: resource.title,
          kind: resource.kind,
          createdAt: resource.createdAt,
          facultyName: resource.facultyName,
          unitId: resource.unitId,
          unitNo: unit.unitNo,
          unitTitle: unit.title,
          subjectCode: subject.subjectCode,
          subjectName: subject.subjectName,
          classId: subject.classId,
          className: subject.className,
        });
      }
    }
  }

  return materials;
}

export async function getStudentProfile(
  auth: AuthContext,
): Promise<ReadOutcome<StudentProfile>> {
  try {
    const result = await getStudentContext(auth);
    if (!result.ok) return result;
    return okResult("student.profile", toSafeProfile(result.data));
  } catch (err) {
    return failResult(
      "student.profile",
      "PROFILE_LOOKUP_FAILED",
      "Your profile could not be loaded right now. Try again shortly.",
    );
  }
}

export async function getStudentSubjects(
  auth: AuthContext,
): Promise<ReadOutcome<{ subjects: SubjectSummary[] }>> {
  try {
    const status = await getStudentAcademicStatusData(auth);
    return okResult("student.subjects", {
      subjects: status.subjects.map(toSubjectSummary),
    });
  } catch (err) {
    return failResult(
      "student.subjects",
      "SUBJECTS_LOOKUP_FAILED",
      "Your subject list could not be loaded right now. Try again shortly.",
    );
  }
}

export async function getStudentStudyMaterials(
  auth: AuthContext,
): Promise<
  ReadOutcome<{
    materials: StudentMaterial[];
    materialsUnassigned: number;
  }>
> {
  try {
    const status = await getStudentAcademicStatusData(auth);
    const materialsUnassigned = status.subjects.reduce(
      (sum, subject) => sum + subject.materialsUnassigned,
      0,
    );
    return okResult("student.study_materials", {
      materials: flattenStudyMaterials(status),
      materialsUnassigned,
    });
  } catch (err) {
    return failResult(
      "student.study_materials",
      "MATERIALS_LOOKUP_FAILED",
      "Your learning materials could not be loaded right now. Try again shortly.",
    );
  }
}

export interface AttendanceSummary {
  period: string;
  range: { from: string; to: string };
  summary: {
    total: number;
    present: number;
    absent: number;
    pct: number | null;
    denominator: string;
    exclusions: string;
  };
  bySubject: Array<{
    subject: string;
    total: number;
    present: number;
    pct: number | null;
  }>;
  note?: string;
}

export interface AttendanceCompact {
  period: string;
  range: { from: string; to: string };
  summary: AttendanceSummary["summary"];
  note?: string;
}

export async function getStudentAttendanceSummary(
  auth: AuthContext,
  args: Record<string, unknown> = {},
): Promise<ReadOutcome<AttendanceSummary>> {
  const result = await getStudentAttendance(auth, args);
  if (!result.ok) return result;
  const data = result.data as {
    period: string;
    range: { from: string; to: string };
    summary: AttendanceSummary["summary"];
    bySubject: AttendanceSummary["bySubject"];
    note?: string;
  };
  return okResult("student.attendance_summary", {
    period: data.period,
    range: data.range,
    summary: data.summary,
    bySubject: data.bySubject,
    note: data.note,
  });
}

export async function getStudentAttendanceCompact(
  auth: AuthContext,
  args: Record<string, unknown> = {},
): Promise<ReadOutcome<AttendanceCompact>> {
  const result = await getStudentAttendance(auth, args);
  if (!result.ok) return result;
  const data = result.data as {
    period: string;
    range: { from: string; to: string };
    summary: AttendanceSummary["summary"];
    note?: string;
  };
  return okResult("student.attendance", {
    period: data.period,
    range: data.range,
    summary: data.summary,
    note: data.note,
  });
}

export async function getStudentAttendanceBySubject(
  auth: AuthContext,
  args: Record<string, unknown> = {},
): Promise<ReadOutcome<AttendanceSummary>> {
  const result = await getStudentAttendance(auth, args);
  if (!result.ok) return result;
  const data = result.data as {
    period: string;
    range: { from: string; to: string };
    summary: AttendanceSummary["summary"];
    bySubject: AttendanceSummary["bySubject"];
    note?: string;
  };
  return okResult("student.attendance_by_subject", {
    period: data.period,
    range: data.range,
    summary: data.summary,
    bySubject: data.bySubject,
    note: data.note,
  });
}

export interface AttendanceByClassItem {
  classId: string | null;
  className: string;
  subject: string;
  total: number;
  present: number;
  pct: number | null;
}

export interface AttendanceByClass {
  period: string;
  range: { from: string; to: string };
  summary: AttendanceSummary["summary"];
  byClass: AttendanceByClassItem[];
  note?: string;
}

export async function getStudentAttendanceByClass(
  auth: AuthContext,
  args: Record<string, unknown> = {},
): Promise<ReadOutcome<AttendanceByClass>> {
  const result = await getStudentAttendance(auth, args);
  if (!result.ok) return result;
  const data = result.data as {
    period: string;
    range: { from: string; to: string };
    summary: AttendanceSummary["summary"];
    byClass: AttendanceByClassItem[];
    note?: string;
  };
  return okResult("student.attendance_by_class", {
    period: data.period,
    range: data.range,
    summary: data.summary,
    byClass: data.byClass,
    note: data.note,
  });
}

export interface TimetableDay {
  date: string;
  day: number;
  periods: Array<{
    period: number;
    start: string;
    end: string;
    hall: string | null;
    subject: string | null;
    faculty: string;
  }>;
  note?: string;
}

export async function getStudentTimetableForDay(
  auth: AuthContext,
  args: Record<string, unknown> = {},
): Promise<ReadOutcome<TimetableDay>> {
  const result = await getStudentTimetable(auth, args);
  if (!result.ok) return result;
  const data = result.data as TimetableDay;
  return okResult("student.timetable", data);
}

export async function getStudentTodayTimetable(
  auth: AuthContext,
): Promise<ReadOutcome<TimetableDay>> {
  const result = await getStudentTimetable(auth);
  if (!result.ok) return result;
  const data = result.data as TimetableDay;
  return okResult("student.timetable_today", data);
}

export interface AcademicSummary {
  generatedAt: string;
  profile: {
    name: string | null;
    roll: string | null;
    year: number | null;
    section: string | null;
    department: string | null;
  };
  attendance: {
    available: boolean;
    period?: string;
    range?: { from: string; to: string };
    summary?: AttendanceSummary["summary"];
    reason?: string;
  };
  timetable: {
    nextPeriod: StudentAcademicStatus["nextPeriod"];
    syllabusPublished: boolean;
    notice: string | null;
  };
  subjects: SubjectSummary[];
  upcomingExams: unknown[];
  exams: {
    available: boolean;
    nextExam: unknown;
    reason?: string;
  };
}

export async function getStudentAcademicSummary(
  auth: AuthContext,
): Promise<ReadOutcome<AcademicSummary>> {
  try {
    const status = await getStudentAcademicStatusData(auth);
    const [attendance, exams] = await Promise.all([
      getStudentAttendance(auth, { period: "all-time" }),
      getStudentExams(auth),
    ]);
    const attendanceData = attendance.ok
      ? (attendance.data as {
          period: string;
          range: { from: string; to: string };
          summary: AttendanceSummary["summary"];
        })
      : null;
    const examsData = exams.ok
      ? (exams.data as {
          nextExam: unknown;
          upcomingExams: unknown[];
        })
      : null;

    return okResult("student.academic_summary", {
      generatedAt: status.generatedAt,
      profile: status.student,
      attendance: attendanceData
        ? {
            available: true,
            period: attendanceData.period,
            range: attendanceData.range,
            summary: attendanceData.summary,
          }
        : {
            available: false,
            reason: (attendance as { ok: false; reason: string }).reason,
          },
      timetable: {
        nextPeriod: status.nextPeriod,
        syllabusPublished: status.syllabusPublished,
        notice: status.notice,
      },
      subjects: status.subjects.map(toSubjectSummary),
      upcomingExams: examsData?.upcomingExams.slice(0, 3) ?? [],
      exams: examsData
        ? { available: true, nextExam: examsData.nextExam }
        : {
            available: false,
            nextExam: null,
            reason: (exams as { ok: false; reason: string }).reason,
          },
    });
  } catch (err) {
    return failResult(
      "student.academic_summary",
      "SUMMARY_LOOKUP_FAILED",
      "Your academic summary could not be loaded right now. Try again shortly.",
    );
  }
}

export async function getStudentExamSchedule(
  auth: AuthContext,
): Promise<
  ReadOutcome<{
    nextExam: unknown;
    upcomingExams: unknown[];
    hallTicket: unknown;
    note?: string;
  }>
> {
  const result = await getStudentExams(auth);
  if (!result.ok) return result;
  const data = result.data as {
    nextExam: unknown;
    upcomingExams: unknown[];
    hallTicket: unknown;
    note?: string;
  };
  return okResult("student.exam_schedule", {
    nextExam: data.nextExam,
    upcomingExams: data.upcomingExams,
    hallTicket: data.hallTicket,
    note: data.note,
  });
}

export async function getStudentAcademicCalendar(
  auth: AuthContext,
): Promise<
  ReadOutcome<{
    events: Array<{
      id: string;
      eventType: string;
      effectiveAt: string;
      metadata: Record<string, unknown>;
    }>;
  }>
> {
  try {
    const { rows } = await query<{
      id: string;
      event_type: string;
      effective_at: string;
      metadata: Record<string, unknown> | null;
    }>(
      `SELECT id::text AS id, event_type, effective_at::text AS effective_at,
              COALESCE(metadata, '{}'::jsonb) AS metadata
         FROM public.academic_calendar
        WHERE effective_at >= NOW() - INTERVAL '30 days'
          AND effective_at <= NOW() + INTERVAL '180 days'
        ORDER BY effective_at ASC
        LIMIT 100`,
    );
    return okResult("student.academic_calendar", {
      events: rows.map((row) => ({
        id: row.id,
        eventType: row.event_type,
        effectiveAt: row.effective_at,
        metadata: row.metadata ?? {},
      })),
    });
  } catch (err) {
    return failResult(
      "student.academic_calendar",
      "CALENDAR_LOOKUP_FAILED",
      "The academic calendar could not be loaded right now. Try again shortly.",
    );
  }
}

export async function getStudentAnnouncements(
  auth: AuthContext,
): Promise<
  ReadOutcome<{
    announcements: Array<{
      title: string;
      priority: string;
      createdAt: string;
      expiresAt: string | null;
    }>;
  }>
> {
  try {
    const { rows } = await query<{
      title: string;
      priority: string;
      created_at: string;
      expires_at: string | null;
    }>(
      `SELECT title, priority, created_at::text AS created_at,
              expires_at::text AS expires_at
         FROM public.announcements
        WHERE is_published = TRUE
          AND (expires_at IS NULL OR expires_at > NOW())
          AND (audience = 'all' OR audience = $1)
        ORDER BY created_at DESC
        LIMIT 25`,
      [auth.role],
    );
    return okResult("student.announcements", {
      announcements: rows.map((row) => ({
        title: row.title,
        priority: row.priority,
        createdAt: row.created_at,
        expiresAt: row.expires_at,
      })),
    });
  } catch (err) {
    return failResult(
      "student.announcements",
      "ANNOUNCEMENTS_LOOKUP_FAILED",
      "Announcements could not be loaded right now. Try again shortly.",
    );
  }
}

export async function getStudentUpcomingClasses(
  auth: AuthContext,
): Promise<
  ReadOutcome<{
    from: string;
    to: string;
    classes: Array<{
      date: string;
      period: number;
      start: string;
      end: string;
      hall: string | null;
      subject: string | null;
      faculty: string;
    }>;
    note?: string;
  }>
> {
  try {
    const context = await getStudentContext(auth);
    if (!context.ok) return context;
    const dow = (() => {
      const d = new Date().getDay();
      return d === 0 ? 7 : d;
    })();
    const { rows } = await query<{
      period_no: number;
      day_of_week: number;
      start_time: string;
      end_time: string;
      hall: string | null;
      subject_code: string | null;
      faculty_name: string | null;
    }>(
      `SELECT cp.period_no, cp.day_of_week,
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
          AND c.section = sd.section`,
      [auth.userId],
    );

    const today = new Date();
    const classes: Array<{
      date: string;
      period: number;
      start: string;
      end: string;
      hall: string | null;
      subject: string | null;
      faculty: string;
    }> = [];
    for (let offset = 1; offset <= 7; offset += 1) {
      const date = new Date(today);
      date.setDate(today.getDate() + offset);
      const dateDow = date.getDay() === 0 ? 7 : date.getDay();
      const iso = date.toISOString().slice(0, 10);
      for (const row of rows) {
        if (row.day_of_week !== dateDow) continue;
        classes.push({
          date: iso,
          period: row.period_no,
          start: row.start_time,
          end: row.end_time,
          hall: row.hall,
          subject: row.subject_code,
          faculty: row.faculty_name ?? "TBA",
        });
      }
    }
    classes.sort((a, b) =>
      a.date === b.date
        ? a.start.localeCompare(b.start)
        : a.date.localeCompare(b.date),
    );

    const from = new Date(today);
    from.setDate(today.getDate() + 1);
    const to = new Date(today);
    to.setDate(today.getDate() + 7);
    return okResult("student.upcoming_classes", {
      from: from.toISOString().slice(0, 10),
      to: to.toISOString().slice(0, 10),
      classes,
      note:
        classes.length === 0
          ? "No classes scheduled in the next 7 days."
          : "Recurring weekly schedule; class_flexible exceptions may not be reflected.",
    });
  } catch (err) {
    return failResult(
      "student.upcoming_classes",
      "UPCOMING_CLASSES_LOOKUP_FAILED",
      "Upcoming classes could not be loaded right now. Try again shortly.",
    );
  }
}