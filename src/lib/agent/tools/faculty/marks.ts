"use server";
/**
 * Faculty marks preparation tool.
 *
 * Called by the agent's `prepare_marks` tool. It:
 *   1. Resolves the authenticated faculty member's assignment context.
 *   2. Finds subjects the faculty teaches across assigned classes.
 *   3. Creates a persistent faculty mission (REQUESTED) for marks entry.
 *   4. Returns subjects with student rosters so faculty can enter marks.
 *
 * AI prepares. Faculty confirms. CEJOS executes.
 */

import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { resolveFacultyAssignmentContext } from "@/lib/faculty/context-resolver";
import { createFacultyMission } from "@/lib/faculty/mission";
import type {
  FacultyAssignmentContext,
  FacultyOperationType,
} from "@/lib/faculty/types";

interface PrepareMarksArgs {
  classId?: string;
  subjectCode?: string;
  examType?: "INTERNAL" | "EXTERNAL" | "CONTINUOUS";
  academicYear?: number;
  term?: string;
  initialRequest?: string;
}

interface StudentRosterEntry {
  studentId: string;
  studentName: string | null;
  rollNumber: string | null;
  existingMarks?: {
    marksId: string | null;
    score: number | null;
    status: string | null;
  } | null;
}

interface SubjectMarksInfo {
  classId: string;
  className: string | null;
  subjectCode: string;
  subjectLabel: string | null;
  examType: string;
  academicYear: number;
  term: string | null;
  roster: StudentRosterEntry[];
  deadline: string | null;
}

export async function prepareMarksMission(
  auth: AuthContext,
  args: Record<string, unknown>,
): Promise<{
  ok: boolean;
  mission?: {
    missionId: string;
    changeSetId: string | null;
    changeSetVersion: number;
    changeHash: string | null;
    status: string;
    operationType: string;
    originalRequest: string;
  };
  subjects?: SubjectMarksInfo[];
  error?: string;
}> {
  const classId = typeof args.classId === "string" ? args.classId : undefined;
  const subjectCode = typeof args.subjectCode === "string" ? args.subjectCode : undefined;
  const examType =
    typeof args.examType === "string" &&
    ["INTERNAL", "EXTERNAL", "CONTINUOUS"].includes(args.examType)
      ? args.examType
      : "INTERNAL";
  const academicYear =
    typeof args.academicYear === "number" ? args.academicYear : new Date().getFullYear();
  const term =
    typeof args.term === "string" ? args.term : null;
  const initialRequest =
    typeof args.initialRequest === "string" ? args.initialRequest : "Prepare marks entry.";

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
    ? facultyCtx.classes.filter((c) => c.classId === classId && c.isActive)
    : facultyCtx.classes.filter((c) => c.isActive);

  if (targetClasses.length === 0) {
    return { ok: false, error: "No assigned active classes found." };
  }

  const targetClassIds = targetClasses.map((c) => c.classId);

  // ── 3. Determine target subjects ──
  const targetSubjects = subjectCode
    ? facultyCtx.subjects.filter(
        (s) => s.subjectCode === subjectCode && targetClassIds.some((cid) => s.classIds.includes(cid)),
      )
    : facultyCtx.subjects.filter((s) =>
        targetClassIds.some((cid) => s.classIds.includes(cid)),
      );

  if (targetSubjects.length === 0) {
    return {
      ok: false,
      error: "No assigned subjects found for the selected classes.",
    };
  }

  // ── 4. Build subject-mark info with student rosters ──
  const subjects: SubjectMarksInfo[] = [];

  for (const subj of targetSubjects) {
    for (const cls of targetClasses) {
      if (!cls.subjectCodes.includes(subj.subjectCode)) continue;

      // Fetch enrolled students for this class (roster via student_details,
      // matching the pattern used by /api/faculty/attendance/roster).
      const { rows: students } = await query<{
        student_id: string;
        student_name: string | null;
        roll_number: string | null;
      }>(
        `
        SELECT u.id AS student_id, u.name AS student_name, sd.roll AS roll_number
        FROM public.classes c
        JOIN public.student_details sd
          ON sd.department = c.department_id
         AND sd.year = c.year
         AND coalesce(NULLIF(trim(sd.section), ''), 'A') = c.section
        JOIN public.users u
          ON u.id = sd.user_id AND u.role = 'student' AND u.deleted_at IS NULL
        WHERE c.id = $1::uuid
        ORDER BY sd.roll, u.name
        `,
        [cls.classId],
      );

      // Fetch existing marks for this subject/class/exam
      const { rows: existingMarks } = await query<{
        student_id: string;
        marks_id: string | null;
        score: number | null;
        status: string | null;
      }>(
        `
        SELECT m.student_id, m.id AS marks_id, m.score, m.status
        FROM public.marks m
        WHERE m.class_id = $1::uuid
          AND m.subject_code = $2
          AND m.exam_type = $3
          AND m.academic_year = $4
          AND ($5::text IS NULL OR m.term = $5::text)
        `,
        [cls.classId, subj.subjectCode, examType, academicYear, term],
      );

      const marksMap = new Map(
        existingMarks.map((m) => [m.student_id, m]),
      );

      const roster: StudentRosterEntry[] = students.map((s) => {
        const existing = marksMap.get(s.student_id);
        return {
          studentId: s.student_id,
          studentName: s.student_name,
          rollNumber: s.roll_number,
          existingMarks: existing
            ? {
                marksId: existing.marks_id,
                score: existing.score,
                status: existing.status,
              }
            : null,
        };
      });

      subjects.push({
        classId: cls.classId,
        className: cls.classLabel,
        subjectCode: subj.subjectCode,
        subjectLabel: subj.subjectName,
        examType,
        academicYear,
        term,
        roster,
        deadline: null, // SLA configured per institution
      });
    }
  }

  if (subjects.length === 0) {
    return {
      ok: false,
      error: "No subjects with enrolled students found for marks entry.",
    };
  }

  // ── 5. Build assignment context for the mission ──
  const missionAssignmentContext: FacultyAssignmentContext = {
    facultyId: facultyCtx.facultyId,
    facultyName: facultyCtx.facultyName,
    departmentId: facultyCtx.departmentId,
    departmentName: facultyCtx.departmentName,
    classes: targetClasses,
    subjects: targetSubjects,
    scheduledSessions: facultyCtx.scheduledSessions.filter((s) =>
      targetClassIds.includes(s.classId),
    ),
    pendingOperations: facultyCtx.pendingOperations.filter((p) =>
      p.classId ? targetClassIds.includes(p.classId) : true,
    ),
    permissions: facultyCtx.permissions,
  };

  // ── 6. Create a persistent faculty mission ──
  const mission = await createFacultyMission({
    auth,
    operationType: "marks_submit" as FacultyOperationType,
    originalRequest: initialRequest,
    assignmentContext: missionAssignmentContext,
  });

  // Store subjects metadata in extracted_data for later use
  await query(
    `UPDATE public.faculty_missions SET extracted_data = $2::jsonb WHERE id = $1::uuid`,
    [mission.id, JSON.stringify({ subjects, examType, academicYear, term })],
  ).catch(() => {});

  return {
    ok: true,
    mission: {
      missionId: mission.id,
      changeSetId: mission.changeSetId ?? null,
      changeSetVersion: 1,
      changeHash: null,
      status: mission.status,
      operationType: mission.operationType,
      originalRequest: mission.originalRequest,
    },
    subjects,
  };
}
