/**
 * Faculty attendance preparation tool.
 *
 * Called by the agent's `prepare_attendance` tool. It:
 *   1. Resolves the authenticated faculty member's assignment context.
 *   2. Finds today's scheduled sessions for the faculty's assigned classes.
 *   3. Creates a persistent faculty mission (REQUESTED).
 *   4. Returns the mission with session info so the agent can present it
 *      to the faculty for OCR/photo intake or manual confirmation.
 *
 * AI prepares. Faculty confirms. CEJOS executes.
 */

import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { resolveFacultyAssignmentContext } from "@/lib/faculty/context-resolver";
import { createFacultyMission, finalizePreparedMission } from "@/lib/faculty/mission";
import type {
  FacultyAssignmentContext,
  FacultyOperationType,
} from "@/lib/faculty/types";

interface SessionDbRow {
  class_schedule_id: string;
  class_id: string;
  class_name: string | null;
  subject_code: string | null;
  subject_label: string | null;
  session_date: string;
  start_time: string;
  end_time: string;
  room: string | null;
  teacher_id: string | null;
  roster_count: number;
  deadline: string | null; // ISO timestamp — session end + 1 hour
}

interface SessionInfo {
  classScheduleId: string;
  classId: string;
  className: string | null;
  subjectCode: string | null;
  subjectLabel: string | null;
  sessionDate: string;
  periodNo: number | null;
  startTime: string;
  endTime: string;
  room: string | null;
  teacherId: string | null;
  rosterCount: number;
  deadline: string | null;
}

export async function prepareAttendanceMission(
  auth: AuthContext,
  args: Record<string, unknown>,
): Promise<{
  ok: boolean;
  mission?: { missionId: string; changeSetId: string | null; changeSetVersion: number; changeHash: string | null; status: string; operationType: string; originalRequest: string };
  sessions?: SessionInfo[];
  error?: string;
}> {
  const classId = typeof args.classId === "string" ? args.classId : undefined;
  const sessionDate =
    typeof args.sessionDate === "string" ? args.sessionDate : new Date().toISOString().slice(0, 10);
  const evidenceFileIds = Array.isArray(args.evidenceFileIds)
    ? args.evidenceFileIds.filter((f): f is string => typeof f === "string")
    : [];
  const initialRequest =
    typeof args.initialRequest === "string" ? args.initialRequest : "Prepare today's attendance.";

  // ── 1. Resolve faculty assignment context ──
  let facultyCtx: FacultyAssignmentContext;
  try {
    facultyCtx = await resolveFacultyAssignmentContext(auth);
  } catch (err) {
    return {
      ok: false,
      error: `Failed to resolve faculty context: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  // ── 2. Determine target classes ──
  if (classId && !facultyCtx.classes.some((c) => c.classId === classId)) {
    return { ok: false, error: "You are not assigned to the requested class." };
  }

  const targetClasses = classId
    ? facultyCtx.classes.filter((c) => c.classId === classId)
    : facultyCtx.classes.filter((c) => c.isActive);

  if (targetClasses.length === 0) {
    return { ok: false, error: "No assigned active classes found." };
  }

  const targetClassIds = targetClasses.map((c) => c.classId);

  // ── 3. Find today's scheduled sessions ──
  const weekday = new Date(sessionDate).getUTCDay();

  const { rows: sessions } = await query<SessionDbRow>(
    `
    SELECT
      cs.id::text AS class_schedule_id,
      cs.class_id::text AS class_id,
      c.name::text AS class_name,
      cs.subject_code::text AS subject_code,
      sc.label::text AS subject_label,
      $1::date AS session_date,
      cs.start_time::text AS start_time,
      cs.end_time::text AS end_time,
      cs.room::text AS room,
      cs.teacher_id::text AS teacher_id,
      (SELECT COUNT(*)
         FROM public.student_details sd
         JOIN public.users u ON u.id = sd.user_id AND u.role = 'student' AND u.deleted_at IS NULL
        WHERE sd.department = c.department_id
          AND sd.year = c.year
          AND coalesce(NULLIF(trim(sd.section), ''), 'A') = c.section
      ) AS roster_count,
      (( $1::date + cs.end_time ) + INTERVAL '1 hour')::timestamptz AS deadline
    FROM public.class_schedule cs
    JOIN public.classes c ON c.id = cs.class_id
    LEFT JOIN public.subjects sc ON sc.code = cs.subject_code
    WHERE cs.class_id = ANY($2::uuid[])
      AND cs.weekday = $3
      AND cs.status = 'active'
      AND (
        cs.teacher_id = $4
        OR EXISTS (
          SELECT 1 FROM public.faculty_assignments fa
          WHERE fa.class_id = cs.class_id
            AND fa.faculty_id = $4
            AND fa.is_active
        )
      )
    ORDER BY cs.start_time
    `,
    [sessionDate, targetClassIds, weekday, auth.userId],
  );

  if (sessions.length === 0) {
    return {
      ok: false,
      error: "No scheduled sessions found for today. Check your timetable or select a different date.",
      sessions: [],
    };
  }

  // ── 4. Build assignment context for the mission ──
  const missionAssignmentContext: FacultyAssignmentContext = {
    facultyId: facultyCtx.facultyId,
    facultyName: facultyCtx.facultyName,
    departmentId: facultyCtx.departmentId,
    departmentName: facultyCtx.departmentName,
    classes: targetClasses,
    subjects: facultyCtx.subjects.filter((s) =>
      s.classIds.some((cid) => targetClassIds.includes(cid)),
    ),
    scheduledSessions: facultyCtx.scheduledSessions.filter((s) =>
      targetClassIds.includes(s.classId) && s.date === sessionDate,
    ),
    pendingOperations: facultyCtx.pendingOperations.filter((p) =>
      p.classId ? targetClassIds.includes(p.classId) : true,
    ),
    permissions: facultyCtx.permissions,
  };

  // ── 5. Create a persistent faculty mission ──
  const mission = await createFacultyMission({
    auth,
    operationType: "attendance_daily" as FacultyOperationType,
    originalRequest: initialRequest,
    assignmentContext: missionAssignmentContext,
  });

  // Store evidence file IDs in the mission's source_evidence_ids via update
  if (evidenceFileIds.length > 0) {
    await query(
      `UPDATE public.faculty_missions SET source_evidence_ids = $2::uuid[] WHERE id = $1::uuid`,
      [mission.id, evidenceFileIds],
    ).catch(() => {});
  }

  // Create the immutable change-set and atomically advance the mission to
  // AWAITING_CONFIRMATION. The returned hash is the exact value faculty must
  // confirm; execute reads the same stored JSON.
  const changes = { sessions, evidenceFileIds };
  const finalized = await finalizePreparedMission({
    missionId: mission.id,
    changes,
    auth,
  });

  return {
    ok: true,
    mission: {
      missionId: mission.id,
      changeSetId: finalized.changeSetId,
      changeSetVersion: finalized.version,
      changeHash: finalized.changeHash,
      status: "AWAITING_CONFIRMATION",
      operationType: mission.operationType,
      originalRequest: mission.originalRequest,
    },
    sessions: sessions.map((s) => ({
      classScheduleId: s.class_schedule_id,
      classId: s.class_id,
      className: s.class_name,
      subjectCode: s.subject_code,
      subjectLabel: s.subject_label,
      sessionDate: s.session_date,
      periodNo: null,
      startTime: s.start_time,
      endTime: s.end_time,
      room: s.room,
      teacherId: s.teacher_id,
      rosterCount: Number(s.roster_count),
      deadline: s.deadline,
    })),
  };
}
