// src/lib/mcp/register-external-tools.ts
// Populates the External Read-Only MCP Registry with approved read-only tools.
//
// Each tool wraps an existing internal read function but is independently
// registered in the EXTERNAL registry — never the internal one.
//
// RULE: Only read operations. No prepare/execute/validate/confirm tools.

import { registerExternalReadOnlyTool } from "./external-read-only-registry";
import { z } from "zod";
import { stripForbiddenFields, createScopedAuth } from "./data-isolation";
import { filterResponse } from "./response-filter";

type ToolSpec = {
  name: string;
  title: string;
  description: string;
  internalModule: string;
  internalFn: string;
  /** Per-tool strict input schema. Defaults to the shared read-only schema. */
  inputSchema?: z.ZodTypeAny;
};

const EMPTY_INPUT = z.object({}).strict();

const attendanceInput = z
  .object({
    period: z.enum(["this-month", "last-month", "all-time"]).optional(),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  })
  .strict()
  .refine(
    (value) => !value.from || !value.to || value.from <= value.to,
    { message: "from must be on or before to" },
  )
  .refine(
    (value) =>
      !value.from ||
      !value.to ||
      Date.parse(value.to) - Date.parse(value.from) <=
        366 * 24 * 60 * 60 * 1000,
    { message: "Date range must not exceed 366 days" },
  );

const timetableInput = z
  .object({
    day: z.number().int().min(1).max(7).optional(),
  })
  .strict();

// ── Academic domain read tools ──────────────────────────────────────────────

const ACADEMIC_TOOLS: ToolSpec[] = [
  {
    name: "academic.get_my_profile",
    title: "Get My Profile",
    description:
      "Read-only compatibility alias for student.get_my_profile. Returns only the signed-in student's own safe profile fields. Student-only; academic:read is not sufficient.",
    internalModule: "student/student-mcp-tools",
    internalFn: "getStudentProfile",
    inputSchema: EMPTY_INPUT,
  },
  {
    name: "academic.get_my_attendance",
    title: "Get My Attendance",
    description: "Read-only: retrieve authenticated user's attendance summary",
    internalModule: "student/read-tools",
    internalFn: "getStudentAttendanceSummary",
  },
  {
    name: "academic.get_my_results",
    title: "Get My Results",
    description: "Read-only: retrieve authenticated user's results",
    internalModule: "student/read-tools",
    internalFn: "getStudentResults",
  },
  {
    name: "academic.get_my_assignments",
    title: "Get My Assignments",
    description: "Read-only: retrieve authenticated user's assignments",
    internalModule: "student/read-tools",
    internalFn: "getStudentAssignments",
  },
  {
    name: "academic.get_my_timetable",
    title: "Get My Timetable",
    description: "Read-only: retrieve authenticated user's timetable",
    internalModule: "student/read-tools",
    internalFn: "getStudentTimetable",
  },
  {
    name: "academic.get_my_academic_status",
    title: "Get My Academic Status",
    description:
      "Read-only: retrieve the student's upcoming periods and per-subject syllabus completion",
    internalModule: "student/read-tools",
    internalFn: "getStudentAcademicStatus",
  },
  {
    name: "academic.get_my_next_topic",
    title: "Get My Next Topic",
    description:
      "Read-only: retrieve the next period and the next topic to teach/study for that subject",
    internalModule: "student/read-tools",
    internalFn: "getStudentNextTopic",
  },
  {
    name: "academic.get_my_syllabus",
    title: "Get My Syllabus",
    description:
      "Read-only: retrieve published syllabus units and faculty-uploaded resources mapped to the student's timetable sections and subjects",
    internalModule: "student/read-tools",
    internalFn: "getStudentSyllabus",
  },
  {
    name: "academic.get_my_attendance_by_class",
    title: "Get My Attendance By Class",
    description:
      "Read-only: retrieve attendance summary and per-class/per-subject breakdown for the student's own records",
    internalModule: "student/read-tools",
    internalFn: "getStudentAttendanceByClass",
  },
];

// ── Student domain tools (student-only) ──────────────────────────────────────
//
// The `student` domain is mapped to the `student_self` role family and the
// `student:academic:read` scope. Only the authenticated `student` role may
// invoke these tools; faculty/HOD/staff/admin/guardian are excluded even if
// they hold academic:read or a broad administrative scope.

const STUDENT_TOOLS: ToolSpec[] = [
  {
    name: "student.get_my_profile",
    title: "Get My Profile",
    description:
      "Read-only: return the signed-in student's own safe profile (identity, department, year, section, semester, course, branch, batch, regulation, type). Never returns hostel, mess, mentor, guardian, warden, capabilities, scope, uniqueId or resolution metadata.",
    internalModule: "student/student-mcp-tools",
    internalFn: "getStudentProfile",
    inputSchema: EMPTY_INPUT,
  },
  {
    name: "student.get_my_academic_summary",
    title: "Get My Academic Summary",
    description:
      "Read-only: one compact self-scoped summary of profile, all-time attendance, next period/syllabus status, subjects and the next three published exams. Deterministic composite read; does not modify records.",
    internalModule: "student/student-mcp-tools",
    internalFn: "getStudentAcademicSummary",
    inputSchema: EMPTY_INPUT,
  },
  {
    name: "student.get_my_attendance",
    title: "Get My Attendance",
    description:
      "Read-only: attendance totals, range and subject breakdown for the signed-in student. Supports this-month, last-month, all-time, or an explicit from/to range (max 366 days). Unmapped attendance is shown as UNMAPPED, not zero.",
    internalModule: "student/student-mcp-tools",
    internalFn: "getStudentAttendanceSummary",
    inputSchema: attendanceInput,
  },
  {
    name: "student.get_my_attendance_summary",
    title: "Get My Attendance Summary",
    description:
      "Read-only: compact attendance totals and date range for the signed-in student. Same self-scoped data as student.get_my_attendance without the subject breakdown.",
    internalModule: "student/student-mcp-tools",
    internalFn: "getStudentAttendanceCompact",
    inputSchema: attendanceInput,
  },
  {
    name: "student.get_my_attendance_by_subject",
    title: "Get My Attendance By Subject",
    description:
      "Read-only: per-subject attendance totals and percentages for the signed-in student. Missing subject metadata is returned as UNMAPPED; missing mappings are not zero attendance.",
    internalModule: "student/student-mcp-tools",
    internalFn: "getStudentAttendanceBySubject",
    inputSchema: attendanceInput,
  },
  {
    name: "student.get_my_attendance_by_class",
    title: "Get My Attendance By Class",
    description:
      "Read-only: per-class/per-subject attendance totals and percentages for the signed-in student. Missing class metadata is returned as an unmapped class, not zero attendance.",
    internalModule: "student/student-mcp-tools",
    internalFn: "getStudentAttendanceByClass",
    inputSchema: attendanceInput,
  },
  {
    name: "student.get_my_timetable",
    title: "Get My Timetable",
    description:
      "Read-only: the signed-in student's own published weekly timetable for an optional day (1=Monday..7=Sunday, defaults to today). Returns periods, room and faculty when mapped; does not expose unpublished or other-class schedules.",
    internalModule: "student/student-mcp-tools",
    internalFn: "getStudentTimetableForDay",
    inputSchema: timetableInput,
  },
  {
    name: "student.get_my_today_timetable",
    title: "Get My Today Timetable",
    description:
      "Read-only: today's periods for the signed-in student's own class from the published timetable clock. Empty result means no classes scheduled today.",
    internalModule: "student/student-mcp-tools",
    internalFn: "getStudentTodayTimetable",
    inputSchema: EMPTY_INPUT,
  },
  {
    name: "student.get_my_syllabus",
    title: "Get My Syllabus",
    description:
      "Read-only: published syllabus units and faculty-uploaded study materials mapped to the signed-in student's own timetable sections. Missing/unpublished syllabus is explicit; students are not assumed to have a syllabus merely by enrollment.",
    internalModule: "student/read-tools",
    internalFn: "getStudentSyllabus",
    inputSchema: EMPTY_INPUT,
  },
  {
    name: "student.get_my_study_materials",
    title: "Get My Study Materials",
    description:
      "Read-only: de-duplicated, faculty-uploaded study materials linked to published syllabus units in the signed-in student's own classes. Includes subject/class/unit context; unassigned materials are counted, not invented.",
    internalModule: "student/student-mcp-tools",
    internalFn: "getStudentStudyMaterials",
    inputSchema: EMPTY_INPUT,
  },
  {
    name: "student.get_my_subjects",
    title: "Get My Subjects",
    description:
      "Read-only: the signed-in student's own subjects with syllabus completion counts and material counts. Completion is null (not 0%) when no published syllabus units exist.",
    internalModule: "student/student-mcp-tools",
    internalFn: "getStudentSubjects",
    inputSchema: EMPTY_INPUT,
  },
  {
    name: "student.get_my_exam_schedule",
    title: "Get My Exam Schedule",
    description:
      "Read-only: the next published exam and up to five upcoming exams from the admin-managed exam schedule, plus hall-ticket eligibility from the same attendance verdict policy used by the student dashboard. No student-specific exam rows are invented.",
    internalModule: "student/student-mcp-tools",
    internalFn: "getStudentExamSchedule",
    inputSchema: EMPTY_INPUT,
  },
  {
    name: "student.get_my_exam_results",
    title: "Get My Exam Results",
    description:
      "Read-only: the signed-in student's own published marks/results from the academics payload. Does not expose fees, hostel, mess, guardian, or administrative notes.",
    internalModule: "student/student-mcp-tools",
    internalFn: "getStudentExamResults",
    inputSchema: EMPTY_INPUT,
  },
  {
    name: "student.get_my_academic_calendar",
    title: "Get My Academic Calendar",
    description:
      "Read-only: institution academic calendar events in a window from 30 days ago to 180 days ahead (semester dates, exams, holidays). Public academic calendar data; no student-specific dates are invented.",
    internalModule: "student/student-mcp-tools",
    internalFn: "getStudentAcademicCalendar",
    inputSchema: EMPTY_INPUT,
  },
  {
    name: "student.get_my_announcements",
    title: "Get My Announcements",
    description:
      "Read-only: published announcements visible to the signed-in student's audience. Self-scoped by audience; no cross-audience announcements.",
    internalModule: "student/student-mcp-tools",
    internalFn: "getStudentAnnouncements",
    inputSchema: EMPTY_INPUT,
  },
  {
    name: "student.get_my_upcoming_classes",
    title: "Get My Upcoming Classes",
    description:
      "Read-only: next 7 days of classes from the signed-in student's recurring published weekly timetable. Notes that class_flexible exceptions may not be reflected.",
    internalModule: "student/student-mcp-tools",
    internalFn: "getStudentUpcomingClasses",
    inputSchema: EMPTY_INPUT,
  },
];

// ── Faculty domain read tools ────────────────────────────────────────────────

const FACULTY_TOOLS: ToolSpec[] = [
  {
    name: "faculty.get_my_profile",
    title: "Get Faculty Profile",
    description: "Read-only: retrieve faculty member's profile",
    internalModule: "faculty/read-tools",
    internalFn: "getFacultyContext",
  },
  {
    name: "faculty.get_my_classes",
    title: "Get My Classes",
    description: "Read-only: retrieve faculty's assigned classes",
    internalModule: "faculty/read-tools",
    internalFn: "getFacultyClasses",
  },
  {
    name: "faculty.get_my_students",
    title: "Get My Students",
    description: "Read-only: retrieve faculty's students",
    internalModule: "faculty/read-tools",
    internalFn: "getFacultyStudents",
  },
];

// ── Generic role read tools (context, dashboard, pending) ───────────────────

const ROLES = [
  "operator",
  "admin",
  "sysadmin",
  "supervisor",
  "guardian",
  "parent",
  "hod",
  "staff",
  "worker",
  "visitor",
  "learner",
  "caretaker",
  "deputy_warden",
  "hostel_manager",
  "principal",
  "vice_principal",
  "oie",
  "exam_branch",
  "exam_superintendent",
  "mess_incharge",
  "emo",
  "dean",
  "chief_warden",
  "controller_examinations",
  "addl_controller_academic",
  "addl_controller_results",
  "addl_controller_automation",
  "council",
  "senate",
  "board_of_studies",
  "curricular_advisory",
  "iqac",
  "academic_audit",
  "anti_ragging_committee",
  "grievance_committee",
  "timetable_committee",
  "estate_committee",
  "hostel",
];

function toPascal(role: string): string {
  return role
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join("");
}

const ROLE_TOOLS: ToolSpec[] = ROLES.flatMap((role) => {
  const p = toPascal(role);
  return [
    {
      name: `${role}.get_context`,
      title: `${p} Context`,
      description: `Read-only: retrieve ${role} context`,
      internalModule: `${role}/read-tools`,
      internalFn: `get${p}Context`,
    },
    {
      name: `${role}.get_dashboard`,
      title: `${p} Dashboard`,
      description: `Read-only: retrieve ${role} dashboard`,
      internalModule: `${role}/read-tools`,
      internalFn: `get${p}Dashboard`,
    },
    {
      name: `${role}.get_pending`,
      title: `${p} Pending`,
      description: `Read-only: retrieve ${role} pending items`,
      internalModule: `${role}/read-tools`,
      internalFn: `get${p}Pending`,
    },
  ];
});

const ALL_TOOLS = [
  ...ACADEMIC_TOOLS,
  ...STUDENT_TOOLS,
  ...FACULTY_TOOLS,
  ...ROLE_TOOLS,
];

// ── Registration ────────────────────────────────────────────────────────────

let registered = false;

const sharedStrictSchema = z
  .object({
    limit: z.number().int().min(1).max(100).optional(),
    offset: z.number().int().min(0).optional(),
    cursor: z.string().optional(),
    search: z.string().max(200).optional(),
    page: z.number().int().min(1).optional(),
    period: z.enum(["this-month", "last-month", "all-time"]).optional(),
  })
  .strict();

export function registerExternalReadOnlyTools(): void {
  if (registered) return;
  registered = true;

  for (const spec of ALL_TOOLS) {
    registerExternalReadOnlyTool({
      name: spec.name,
      title: spec.title,
      description: spec.description,
      // Per-tool strict schema when supplied; otherwise the shared read-only
      // pagination/query schema. Never a permissive passthrough.
      inputSchema: spec.inputSchema ?? sharedStrictSchema,
      risk: "read",
      handler: async (auth, args) => {
        // 1. Strip any client-supplied forbidden fields (identity, role, resource IDs)
        const safeArgs = stripForbiddenFields(args);
        // 2. Create scoped auth (only server-resolved fields)
        const scopedAuth = createScopedAuth(auth);
        // 3. Dynamic import to avoid loading all modules at startup
        const mod = await import(`@/lib/agent/tools/${spec.internalModule}`);
        const fn = mod[spec.internalFn];
        if (typeof fn !== "function") {
          throw new Error(
            `Internal function ${spec.internalFn} not found in ${spec.internalModule}`,
          );
        }
        // 4. Call with scoped auth only — never pass client args as identity
        const rawResult = await fn(scopedAuth, safeArgs);
        // 5. Apply response filtering — data minimization + deny-list
        return filterResponse(spec.name, rawResult);
      },
    });
  }
}

// Auto-register on import
registerExternalReadOnlyTools();
