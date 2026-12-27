// src/lib/faculty/context-resolver.ts
// Faculty Assignment Context Resolver.
// Resolves the authenticated faculty member's complete assignment context:
// departments, classes, subjects, scheduled sessions, pending operations,
// and permission boundaries. Never assumes one department/class/subject.
// Backend authorization and RLS remain authoritative.

import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import {
  FacultyAssignmentContext,
  FacultyClassAssignment,
  FacultySubjectAssignment,
  FacultyScheduledSession,
  FacultyPendingOperation,
  FacultyPermissionSet,
} from "./types";

interface ClassDbRow {
  id: string;
  department_id: string;
  name: string | null;
  year: number | null;
  section: string | null;
  class_teacher_id: string | null;
  is_active: boolean;
}

interface AssignmentDbRow {
  class_id: string;
  subject_code: string | null;
  is_active: boolean;
}

interface SessionDbRow {
  id: string;
  class_id: string;
  subject_code: string | null;
  weekday: number;
  start_time: string | null;
  end_time: string | null;
  room: string | null;
  status: string | null;
  attendance_marked_today: boolean | null;
}

interface DisputeDbRow {
  id: string;
  date: string;
}

/** Resolve the full faculty assignment context for an authenticated user. */
export async function resolveFacultyAssignmentContext(
  auth: AuthContext,
): Promise<FacultyAssignmentContext> {
  // ── 1. Faculty identity & department ─────────────────────────────────────
  const facultyRow = await query<{
    id: string;
    name: string | null;
    department_id: string | null;
  }>(
    `SELECT id, name, department_id
       FROM public.users
      WHERE id = $1::uuid AND role = 'faculty'
      LIMIT 1`,
    [auth.userId],
  );

  const faculty = facultyRow.rows[0];
  if (!faculty) {
    throw new Error("FACULTY_NOT_FOUND");
  }

  const facultyId = faculty.id;
  const departmentId = faculty.department_id;

  // ── 2. Class assignments ─────────────────────────────────────────────────
  const assignmentRows = await query<AssignmentDbRow>(
    `SELECT fa.class_id::text AS class_id,
            fa.subject_code,
            fa.is_active
       FROM public.faculty_assignments fa
      WHERE fa.faculty_id = $1::uuid
        AND fa.is_active = TRUE
      ORDER BY fa.class_id, fa.subject_code`,
    [facultyId],
  );

  // Fetch class details for each assigned class
  const classDetails = new Map<string, ClassDbRow>();
  for (const row of assignmentRows.rows) {
    if (classDetails.has(row.class_id)) continue;
    const classRows = await query<ClassDbRow>(
      `SELECT id, department_id, name, year, section,
              class_teacher_id, is_active
         FROM public.classes
        WHERE id = $1::uuid
        LIMIT 1`,
      [row.class_id],
    );
    if (classRows.rows[0]) {
      classDetails.set(row.class_id, classRows.rows[0]);
    }
  }

  // Build per-class assignments
  const classMap = new Map<string, FacultyClassAssignment>();
  for (const row of assignmentRows.rows) {
    const classRow = classDetails.get(row.class_id);
    if (!classRow) continue;

    if (!classMap.has(row.class_id)) {
      classMap.set(row.class_id, {
        classId: classRow.id,
        classLabel: classRow.name ?? `Class ${classRow.year}-${classRow.section}`,
        departmentId: classRow.department_id,
        year: classRow.year ?? null,
        section: classRow.section ?? null,
        role: 'subject_faculty',
        subjectCodes: [],
        isActive: classRow.is_active,
      });
    }
    const ca = classMap.get(row.class_id)!;
    if (row.subject_code && !ca.subjectCodes.includes(row.subject_code)) {
      ca.subjectCodes.push(row.subject_code);
    }
    // Upgrade to class_teacher if this faculty is the class teacher
    if (classRow.class_teacher_id === facultyId) {
      ca.role = ca.subjectCodes.length > 0 ? 'both' : 'class_teacher';
    }
  }

  const classes = Array.from(classMap.values());

  // ── 3. Subject assignments ───────────────────────────────────────────────
  const subjectMap = new Map<string, FacultySubjectAssignment>();
  for (const row of assignmentRows.rows) {
    if (!row.subject_code) continue;
    if (!subjectMap.has(row.subject_code)) {
      subjectMap.set(row.subject_code, {
        subjectCode: row.subject_code,
        subjectName: null,
        departmentId: departmentId ?? '',
        classIds: [],
      });
    }
    const sa = subjectMap.get(row.subject_code)!;
    if (!sa.classIds.includes(row.class_id)) {
      sa.classIds.push(row.class_id);
    }
  }
  const subjects = Array.from(subjectMap.values());

  // ── 4. Scheduled sessions (next occurrence per weekday entry) ────────────
  // class_schedule is a weekly timetable (weekday 0-6), not dated rows. We
  // compute the next calendar date each entry runs (today or the upcoming
  // matching weekday) and derive attendance-marked state from today's
  // attendance_records for that class.
  const classIds = classes.map(c => c.classId);
  let sessionRows: SessionDbRow[] = [];
  if (classIds.length > 0) {
    const sessions = await query<SessionDbRow>(
      `SELECT cs.id::text AS id,
              cs.class_id::text AS class_id,
              cs.subject_code,
              cs.weekday,
              cs.start_time::text AS start_time,
              cs.end_time::text AS end_time,
              cs.room,
              cs.status,
              EXISTS (
                SELECT 1 FROM public.attendance_records ar
                 WHERE ar.class_id = cs.class_id
                   AND ar.date = CURRENT_DATE
                 LIMIT 1
              ) AS attendance_marked_today
         FROM public.class_schedule cs
        WHERE cs.class_id = ANY($1::uuid[])
          AND cs.status = 'active'
        ORDER BY cs.weekday ASC, cs.start_time ASC
        LIMIT 50`,
      [classIds],
    );
    sessionRows = sessions.rows;
  }

  // Map weekday (0=Sun..6=Sat) to the next matching calendar date.
  const today = new Date();
  const nextDateForWeekday = (weekday: number): string => {
    const d = new Date(today);
    const delta = (weekday - d.getUTCDay() + 7) % 7;
    d.setUTCDate(d.getUTCDate() + delta);
    return d.toISOString().slice(0, 10);
  };

  const scheduledSessions: FacultyScheduledSession[] = sessionRows.map(r => ({
    sessionId: r.id,
    classId: r.class_id,
    classLabel: classes.find(c => c.classId === r.class_id)?.classLabel ?? '',
    subjectCode: r.subject_code ?? '',
    subjectLabel: '',
    date: nextDateForWeekday(r.weekday),
    periodNumber: 0,
    startTime: r.start_time ?? '',
    endTime: r.end_time ?? '',
    roomNumber: r.room ?? null,
    status: (r.status ?? 'scheduled') as any,
    attendanceMarked: Boolean(r.attendance_marked_today),
  }));

  // ── 5. Pending operations (disputes) ─────────────────────────────────────
  const pendingOperations: FacultyPendingOperation[] = [];

  if (classIds.length > 0) {
    const disputeRows = await query<DisputeDbRow>(
      `SELECT DISTINCT ad.id::text AS id, ad.date::text AS date
         FROM public.attendance_disputes ad
         JOIN public.attendance_records ar ON ar.person_id = ad.person_id
        WHERE ad.status = 'OPEN'
          AND ar.class_id = ANY($1::uuid[])
        ORDER BY ad.date DESC
        LIMIT 20`,
      [classIds],
    );
    for (const d of disputeRows.rows) {
      pendingOperations.push({
        id: d.id,
        type: 'attendance_dispute',
        title: 'Attendance dispute awaiting review',
        deadline: d.date,
        classId: null,
        subjectCode: null,
        urgency: 'medium',
      });
    }
  }

  // ── 6. Permission boundaries ─────────────────────────────────────────────
  const permissions: FacultyPermissionSet = {
    canMarkAttendance: true,
    canSubmitMarks: true,
    canAmendLockedAttendance: false,
    canResolveDisputes: true,
    canRequestScheduleSwap: true,
    canRequestClassCancellation: true,
    canSignEventPermissions: false,
    canManageMentees: true,
  };

  return {
    facultyId,
    facultyName: faculty.name,
    departmentId,
    departmentName: null,
    classes,
    subjects,
    scheduledSessions,
    pendingOperations,
    permissions,
  };
}
