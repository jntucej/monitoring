/* ───────────────────────────────────────────────────────────────────────
 * src/contracts/classes.ts
 * Backend contract for the classes + faculty system.
 * READ-ONLY for all agent groups. This file is the single source of
 * truth: types, route specs, RLS scopes, and input schemas.
 *
 * Conventions mirrored from the live codebase:
 *   - Response envelope: ok(data) → { success: true, data },
 *     fail(code, msg, status) → { success: false, error: { code, message } }
 *   - Auth context (AuthContext) fields: userId, role, departmentId, gateId
 *   - Postgres access via @/lib/postgres: query<T>(sql, params)
 * ─────────────────────────────────────────────────────────────────────── */

// ─── Core entity types ───────────────────────────────────────────────────

export interface ClassRow {
  id: string;
  departmentId: string;
  year: number;
  section: string;
  name: string | null;
  classTeacherId: string | null;
  roomNumber: string | null;
  capacity: number | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  createdBy?: string | null;
  lastModifiedBy?: string | null;

  // ── Rich academic configuration ──
  program?: string | null;
  regulation?: string | null;
  academicYear?: string | null;
  semester?: number | null;
  instructionalDays?: number | null;
  minStudents?: number | null;
  maxStudents?: number | null;
  minAttendancePct?: number | null;
  condonationPct?: number | null;
  ciPct?: number | null;
  seePct?: number | null;
  passThresholdPct?: number | null;
  seePassThresholdPct?: number | null;
  credits?: number | null;
  classInchargeId?: string | null;

  // ── Client-side only ──
  studentCount?: number;
}

export interface FacultyAssignment {
  id: string;
  facultyId: string;
  classId: string;
  subjectCode: string;
  role: "class_teacher" | "subject_faculty" | "assistant";
  assignedBy: string | null;
  assignedAt: string;
  isActive: boolean;

  // ── Department visibility (for cross-department teaching transparency) ──
  facultyDepartmentId: string | null;
  classDepartmentId: string | null;

  // ── The HOD/director of the faculty's own department (for cross-dept routing) ──
  facultyDepartmentHodName: string | null;
  facultyDepartmentHodEmail: string | null;
}

// ══════════════════════════════════════════════════════════════════════════════
// ACADEMIC HIERARCHY ENTITIES (Programs, Branches, Courses, Years, etc.)
// ══════════════════════════════════════════════════════════════════════════════

export interface AcademicProgram {
  code: string;
  name: string;
  durationYears: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AcademicBranch {
  code: string;
  shortName: string;
  fullName: string;
  mergedInto: string | null;
  effectiveFrom: string;
  effectiveTo: string | null;
  isActive: boolean;
}

export interface AcademicYear {
  code: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  createdAt: string;
}

export interface EntryMode {
  code: string;
  programCode: string;
  label: string;
  startingYearOfStudy: number;
  durationYears: number;
}

export interface AcademicRegulation {
  code: string;
  programCode: string;
  effectiveFrom: string;
  isActive: boolean;
}

export interface AcademicCourse {
  code: string;
  title: string;
  branchCode: string;
  regulationCode: string;
  semesterNumber: number;
  credits: number;
  isActive: boolean;
  effectiveFrom: string;
  effectiveTo: string | null;
}

// ══════════════════════════════════════════════════════════════════════════════
// INPUT SCHEMAS (create / update)
// ══════════════════════════════════════════════════════════════════════════════

export interface CreateProgramInput {
  code: string;
  name: string;
  durationYears: number;
}

export interface UpdateProgramInput {
  name?: string;
  durationYears?: number;
  isActive?: boolean;
}

export interface CreateBranchInput {
  code: string;
  shortName: string;
  fullName: string;
  mergedInto?: string | null;
  effectiveFrom?: string;
  effectiveTo?: string | null;
  isActive?: boolean;
}

export interface UpdateBranchInput {
  shortName?: string;
  fullName?: string;
  mergedInto?: string | null;
  effectiveFrom?: string;
  effectiveTo?: string | null;
  isActive?: boolean;
}

export interface CreateYearInput {
  code: string;
  startDate: string;
  endDate: string;
  isCurrent?: boolean;
}

export interface UpdateYearInput {
  startDate?: string;
  endDate?: string;
  isCurrent?: boolean;
}

export interface CreateEntryModeInput {
  code: string;
  programCode: string;
  label: string;
  startingYearOfStudy?: number;
  durationYears?: number;
}

export interface CreateRegulationInput {
  code: string;
  programCode: string;
  effectiveFrom: string;
  isActive?: boolean;
}

export interface CreateCourseInput {
  code: string;
  title: string;
  branchCode: string;
  regulationCode: string;
  semesterNumber: number;
  credits?: number;
  effectiveFrom?: string;
  effectiveTo?: string | null;
}

// ══════════════════════════════════════════════════════════════════════════════
// SAFE DELETE / DEPENDENCY ANALYSIS / BACKUP TYPES
// ══════════════════════════════════════════════════════════════════════════════

export interface DependencyImpact {
  type: string;          // 'class' | 'subject' | 'faculty_assignment' | 'academic_course' | 'student_history'
  id: string;
  name: string;
  impact: string;
}

export interface DeleteImpactReport {
  canDelete: boolean;
  impactCount: number;
  impacts: DependencyImpact[];
  snapshotId: string | null;
  message: string;
}

export interface BackupSnapshot {
  id: string;
  entityType: string;
  entityId: string;
  snapshot: Record<string, unknown>;
  deletedBy: string | null;
  deletedAt: string;
  reason: string | null;
}

// ══════════════════════════════════════════════════════════════════════════════
// ROUTE REGISTRY EXTENSIONS (academic hierarchy APIs)
// ══════════════════════════════════════════════════════════════════════════════

export const ACADEMIC_HIERARCHY_ROUTES = [
  // ── Programs ──
  { m: "GET", p: "/api/academic/programs", s: "admin", r: null, o: "AcademicProgram[]", f: "src/app/api/academic/programs/route.ts" },
  { m: "POST", p: "/api/academic/programs", s: "admin", r: "CreateProgramInput", o: "AcademicProgram", f: "src/app/api/academic/programs/route.ts" },
  { m: "PATCH", p: "/api/academic/programs/[code]", s: "admin", r: "UpdateProgramInput", o: "AcademicProgram", f: "src/app/api/academic/programs/[code]/route.ts" },
  { m: "DELETE", p: "/api/academic/programs/[code]", s: "admin", r: null, o: "DeleteImpactReport", f: "src/app/api/academic/programs/[code]/route.ts" },
  { m: "POST", p: "/api/academic/programs/[code]/dry-run", s: "admin", r: null, o: "DeleteImpactReport", f: "src/app/api/academic/programs/[code]/dry-run/route.ts" },

  // ── Branches ──
  { m: "GET", p: "/api/academic/branches", s: "admin", r: null, o: "AcademicBranch[]", f: "src/app/api/academic/branches/route.ts" },
  { m: "POST", p: "/api/academic/branches", s: "admin", r: "CreateBranchInput", o: "AcademicBranch", f: "src/app/api/academic/branches/route.ts" },
  { m: "PATCH", p: "/api/academic/branches/[code]", s: "admin", r: "UpdateBranchInput", o: "AcademicBranch", f: "src/app/api/academic/branches/[code]/route.ts" },
  { m: "DELETE", p: "/api/academic/branches/[code]", s: "admin", r: null, o: "DeleteImpactReport", f: "src/app/api/academic/branches/[code]/route.ts" },
  { m: "POST", p: "/api/academic/branches/[code]/dry-run", s: "admin", r: null, o: "DeleteImpactReport", f: "src/app/api/academic/branches/[code]/dry-run/route.ts" },

  // ── Academic Years ──
  { m: "GET", p: "/api/academic/years", s: "admin", r: null, o: "AcademicYear[]", f: "src/app/api/academic/years/route.ts" },
  { m: "POST", p: "/api/academic/years", s: "admin", r: "CreateYearInput", o: "AcademicYear", f: "src/app/api/academic/years/route.ts" },
  { m: "PATCH", p: "/api/academic/years/[code]", s: "admin", r: "UpdateYearInput", o: "AcademicYear", f: "src/app/api/academic/years/[code]/route.ts" },
  { m: "DELETE", p: "/api/academic/years/[code]", s: "admin", r: null, o: "DeleteImpactReport", f: "src/app/api/academic/years/[code]/route.ts" },
  { m: "POST", p: "/api/academic/years/[code]/dry-run", s: "admin", r: null, o: "DeleteImpactReport", f: "src/app/api/academic/years/[code]/dry-run/route.ts" },

  // ── Entry Modes ──
  { m: "GET", p: "/api/academic/entry-modes", s: "admin", r: null, o: "EntryMode[]", f: "src/app/api/academic/entry-modes/route.ts" },
  { m: "POST", p: "/api/academic/entry-modes", s: "admin", r: "CreateEntryModeInput", o: "EntryMode", f: "src/app/api/academic/entry-modes/route.ts" },
  { m: "DELETE", p: "/api/academic/entry-modes/[code]", s: "admin", r: null, o: "DeleteImpactReport", f: "src/app/api/academic/entry-modes/[code]/route.ts" },
  { m: "POST", p: "/api/academic/entry-modes/[code]/dry-run", s: "admin", r: null, o: "DeleteImpactReport", f: "src/app/api/academic/entry-modes/[code]/dry-run/route.ts" },

  // ── Regulations ──
  { m: "GET", p: "/api/academic/regulations", s: "admin", r: null, o: "AcademicRegulation[]", f: "src/app/api/academic/regulations/route.ts" },
  { m: "POST", p: "/api/academic/regulations", s: "admin", r: "CreateRegulationInput", o: "AcademicRegulation", f: "src/app/api/academic/regulations/route.ts" },
  { m: "DELETE", p: "/api/academic/regulations/[code]", s: "admin", r: null, o: "DeleteImpactReport", f: "src/app/api/academic/regulations/[code]/route.ts" },
  { m: "POST", p: "/api/academic/regulations/[code]/dry-run", s: "admin", r: null, o: "DeleteImpactReport", f: "src/app/api/academic/regulations/[code]/dry-run/route.ts" },

  // ── Courses ──
  { m: "GET", p: "/api/academic/courses", s: "admin", r: null, o: "AcademicCourse[]", f: "src/app/api/academic/courses/route.ts" },
  { m: "POST", p: "/api/academic/courses", s: "admin", r: "CreateCourseInput", o: "AcademicCourse", f: "src/app/api/academic/courses/route.ts" },
  { m: "DELETE", p: "/api/academic/courses/[code]", s: "admin", r: null, o: "DeleteImpactReport", f: "src/app/api/academic/courses/[code]/route.ts" },
  { m: "POST", p: "/api/academic/courses/[code]/dry-run", s: "admin", r: null, o: "DeleteImpactReport", f: "src/app/api/academic/courses/[code]/dry-run/route.ts" },

  // ── Backups ──
  { m: "GET", p: "/api/academic/backups", s: "admin", r: null, o: "BackupSnapshot[]", f: "src/app/api/academic/backups/route.ts" },
] as const;

// ═══════════════════════════════════════════════════════════════════════════════
// RLS / scope predicates for hierarchy entities
// ═══════════════════════════════════════════════════════════════════════════════

export const HIERARCHY_SCOPES = {
  admin: "caller.role IN ('admin','sysadmin')",
} as const;

export interface Subject {
  code: string;
  label: string;
  departmentId: string | null;
  color: string;
  sortOrder: number;
  isActive: boolean;
}

export interface MyClass extends ClassRow {
  /** Set only for role=subject_faculty: the subjects this faculty teaches in the class. */
  subjectCodes?: string[];
  // ── Rich academic configuration (classes_configuration migration) ──
  program?: string | null;
  regulation?: string | null;
  ciPct?: number | null;
  seePct?: number | null;
  minAttendancePct?: number | null;
  condonationPct?: number | null;
  credits?: number;
}

export interface ClassOverview {
  classRow: ClassRow;
  /** Roster: joined users + student_details, Person-shaped. */
  students: Array<{
    id: string;
    name: string;
    roll: string;
    year: number | null;
    section: string | null;
  }>;
  /** Today's attendance count for this class. */
  todayPresent: number;
  todayAbsent: number;
  totalStudents: number;
  /** This-week attendance counts (last 7 days). */
  weekPresent?: number;
  weekAbsent?: number;
  /** Open disputes raised this week. */
  disputesThisWeek?: Array<{
    studentId: string;
    studentName: string;
    date: string;
    reason: string;
    status: string;
  }>;
  /**
   * Each roster student's most recent status *before today*, for deterministic
   * prefill on the take-attendance page (faculty only edits who differs).
   * Absent / undefined = no prior mark to carry forward.
   */
  lastStatus?: Record<string, "present" | "late" | "absent" | undefined>;
}

// ─── Input schemas (validated in handlers) ──────────────────────────────

export interface CreateClassInput {
  departmentId: string;
  year: number;
  section: string;
  name?: string;
  roomNumber?: string;
  capacity?: number;

  // ── Rich academic configuration ──
  program?: string;
  regulation?: string;
  academicYear?: string;
  semester?: number;
  instructionalDays?: number;
  minStudents?: number;
  maxStudents?: number;
  minAttendancePct?: number;
  condonationPct?: number;
  ciPct?: number;
  seePct?: number;
  passThresholdPct?: number;
  seePassThresholdPct?: number;
  credits?: number;
  classInchargeId?: string;
}

export interface UpdateClassInput {
  classTeacherId?: string | null;
  name?: string | null;
  roomNumber?: string | null;
  capacity?: number | null;
  isActive?: boolean;

  // ── Rich academic configuration ──
  program?: string | null;
  regulation?: string | null;
  academicYear?: string | null;
  semester?: number | null;
  instructionalDays?: number | null;
  minStudents?: number | null;
  maxStudents?: number | null;
  minAttendancePct?: number | null;
  condonationPct?: number | null;
  ciPct?: number | null;
  seePct?: number | null;
  passThresholdPct?: number | null;
  seePassThresholdPct?: number | null;
  credits?: number | null;
  classInchargeId?: string | null;
}

// ─── Zod schema for PATCH /api/classes/[id] ────────────────────────────────
// Runtime validation boundary for the request body. Mirrors UpdateClassInput
// exactly: every field optional (partial update), nullable where the contract
// allows clearing, strict on unknown keys so a typo'd field is rejected rather
// than silently dropped. Non-negative integer guards match the existing
// capacity check and extend it to the other numeric fields.
//
// NOTE: this schema is the single source of truth for the PATCH body shape.
// UpdateClassInput above remains the TypeScript contract; if you change one,
// change the other.
import { z } from "zod";

const uuidOrNull = z
  .string()
  .uuid("must be a valid UUID")
  .nullable()
  .optional();

const nonNegativeIntOrNull = z
  .number()
  .int("must be a whole number")
  .min(0, "must be non-negative")
  .nullable()
  .optional();

export const UpdateClassInputSchema = z
  .object({
    classTeacherId: uuidOrNull,
    name: z.string().min(1, "must not be empty").nullable().optional(),
    roomNumber: z.string().nullable().optional(),
    capacity: nonNegativeIntOrNull,
    isActive: z.boolean().optional(),

    // ── Rich academic configuration ──
    program: z.string().nullable().optional(),
    regulation: z.string().nullable().optional(),
    academicYear: z.string().nullable().optional(),
    semester: z
      .number()
      .int("must be a whole number")
      .min(0, "must be non-negative")
      .nullable()
      .optional(),
    instructionalDays: nonNegativeIntOrNull,
    minStudents: nonNegativeIntOrNull,
    maxStudents: nonNegativeIntOrNull,
    minAttendancePct: nonNegativeIntOrNull,
    condonationPct: nonNegativeIntOrNull,
    ciPct: nonNegativeIntOrNull,
    seePct: nonNegativeIntOrNull,
    passThresholdPct: nonNegativeIntOrNull,
    seePassThresholdPct: nonNegativeIntOrNull,
    credits: nonNegativeIntOrNull,
    classInchargeId: uuidOrNull,
  })
  .strict();

export type UpdateClassInputZod = z.infer<typeof UpdateClassInputSchema>;

export interface AssignInput {
  facultyId: string;
  classId: string;
  subjectCode: string;
  role: "subject_faculty" | "assistant";
}

// ─── Route specs (path → method → scope → input → output) ───────────────

export interface RouteSpec {
  m: "GET" | "POST" | "PATCH" | "DELETE";
  p: string;
  s: string; // scope label
  r: string | null; // input ref
  o: string; // output type ref
  f: string; // source file
}

export const ROUTES: RouteSpec[] = [
  { m: "GET", p: "/api/classes", s: "hod|admin", r: null, o: "ClassRow[]", f: "src/app/api/classes/route.ts" },
  { m: "POST", p: "/api/classes", s: "hod|admin", r: "CreateClassInput", o: "ClassRow", f: "src/app/api/classes/route.ts" },
  { m: "GET", p: "/api/classes/[id]", s: "hod|teacher|assigned|admin", r: null, o: "ClassRow", f: "src/app/api/classes/[id]/route.ts" },
  { m: "PATCH", p: "/api/classes/[id]", s: "hod|admin", r: "UpdateClassInput", o: "ClassRow", f: "src/app/api/classes/[id]/route.ts" },
  { m: "GET", p: "/api/classes/[id]/students", s: "hod|teacher|assigned|admin", r: null, o: "Person[]", f: "src/app/api/classes/[id]/students/route.ts" },
  { m: "GET", p: "/api/faculty-assignments", s: "hod|self|admin", r: null, o: "FacultyAssignment[]", f: "src/app/api/faculty-assignments/route.ts" },
  { m: "POST", p: "/api/faculty-assignments", s: "hod|admin", r: "AssignInput", o: "FacultyAssignment", f: "src/app/api/faculty-assignments/route.ts" },
  { m: "DELETE", p: "/api/faculty-assignments/[id]", s: "hod|admin", r: null, o: "void", f: "src/app/api/faculty-assignments/[id]/route.ts" },
  { m: "GET", p: "/api/config/subjects", s: "auth", r: null, o: "Subject[]", f: "src/app/api/config/subjects/route.ts" },
  { m: "GET", p: "/api/faculty/my-classes", s: "faculty", r: "?role=", o: "MyClass[]", f: "src/app/api/faculty/my-classes/route.ts" },
  { m: "GET", p: "/api/faculty/my-class/[id]", s: "teacher|assigned", r: null, o: "ClassOverview", f: "src/app/api/faculty/my-class/[id]/route.ts" },
  { m: "GET", p: "/api/departments/[dept]/classes", s: "hod|admin", r: null, o: "ClassRow[]", f: "src/app/api/departments/[dept]/classes/route.ts" },
] as const;

// ─── RLS / scope predicates (each handler enforces its own) ─────────────

export const SCOPES = {
  hod: "caller.role='hod' AND caller.department_id = target.department_id",
  teacher: "classes.class_teacher_id = caller.id",
  assigned: "EXISTS faculty_assignments WHERE faculty_id=caller.id AND class_id=target.id AND is_active",
  self: "faculty_assignments.faculty_id = caller.id",
  admin: "caller.role IN ('admin','sysadmin')",
} as const;

// ─── Response envelope (mirrors src/server/http/response.ts) ────────────

export interface OkResponse<T> {
  success: true;
  data: T;
}

export interface FailResponse {
  success: false;
  error: {
    code: string;
    message: string;
  };
}
