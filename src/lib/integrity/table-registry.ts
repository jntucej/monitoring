// src/lib/integrity/table-registry.ts
// Authoritative, version-controlled table + relationship registry (CEJOS).
//
// This is the SINGLE source of truth for "which tables belong to which
// domain, their PKs, relationship columns, detector coverage, and change-
// capture mode." It drives GET /api/integrity/[domain]/tables and the
// workbench Tables tab — NOT 50 hand-written endpoints.
//
// Grounding rules (spec):
//   - Table names / PKs / FKs / triggers were verified against the LIVE
//     database (pg_constraint, pg_attribute, pg_trigger) — not inferred from
//     migration files. A trigger in a migration is NOT proof it is
//     installed; `triggerCaptured` below reflects the verified live state
//     and is RE-VERIFIED at request time by domain-capabilities (see
//     `verifyTriggerCaptured`), so a dropped trigger can't be claimed as
//     active.
//   - No arbitrary SQL from request parameters. Only allowlisted registry
//     identifiers are ever interpolated; counts run through safe,
//     schema-qualified identifiers.
//   - Not every PK is a UUID (subjects.code, departments… some are text
//   codes). PK types are recorded explicitly.
//
// coverage_status is DERIVED, never asserted: a table with no detectors and
// no trigger is `UNCOVERED` (a gap), not silently "fine".

import type { DomainId } from "./domains";

export type TableKind = "CANONICAL" | "DERIVED" | "HISTORICAL" | "LEGACY" | "CONFIG" | "LEDGER";
export type RelationshipKind = "FK" | "LOGICAL" | "VIEW";
export type CaptureMode = "TRIGGER" | "RECONCILE_ONLY";

export interface Relationship {
  /** This table's joining column(s). */
  from: string;
  /** Target table (schema-qualified at query time). */
  to: string;
  /** Target column(s). */
  toCol: string;
  /** FK = physical constraint; LOGICAL = application-level join; VIEW = derived. */
  kind: RelationshipKind;
  /** Human meaning. */
  meaning: string;
}

export interface IntegrityTableEntry {
  domain: DomainId;
  /** Bare table name; the capability layer schema-qualifies it. */
  name: string;
  pk: string[];
  kind: TableKind;
  /** Verified relationship columns / logical joins for this table. */
  relationships: Relationship[];
  /** Detector rule ids that actually evaluate this table's relationships. */
  detectors: string[];
  /** Live-verified: an AFTER INSERT/UPDATE integrity_enqueue trigger exists. */
  triggerCaptured: boolean;
  captureMode: CaptureMode;
  /** Empty/edge notes (e.g. "0 rows in prod", "legacy, not consulted"). */
  note?: string;
}

// Verified against pg_constraint / pg_trigger (2026-12-29).
export const TABLE_REGISTRY: IntegrityTableEntry[] = [
  // ── STUDENTS ──────────────────────────────────────────────────────────────
  {
    domain: "students",
    name: "users",
    pk: ["id"],
    kind: "CANONICAL",
    relationships: [
      { from: "id", to: "student_details", toCol: "user_id", kind: "FK", meaning: "student academic record" },
      { from: "role", to: "student_details", toCol: "user_id", kind: "LOGICAL", meaning: "students have exactly one detail row" },
    ],
    detectors: ["I-01-student-without-details", "I-03-missing-current-enrollment", "I-10-missing-department-workplace", "I-11-faculty-unassigned", "I-12-faculty-subject-no-class"],
    triggerCaptured: true,
    captureMode: "TRIGGER",
  },
  {
    domain: "students",
    name: "student_details",
    pk: ["user_id"],
    kind: "CANONICAL",
    relationships: [
      { from: "user_id", to: "users", toCol: "id", kind: "FK", meaning: "identity" },
      { from: "class_id", to: "classes", toCol: "id", kind: "FK", meaning: "canonical class enrollment" },
      { from: "guardian_id", to: "users", toCol: "id", kind: "FK", meaning: "guardian link" },
      { from: "room_id", to: "hostel_rooms", toCol: "id", kind: "FK", meaning: "hostel room" },
      { from: "warden_id", to: "users", toCol: "id", kind: "FK", meaning: "hostel warden" },
    ],
    detectors: ["I-01-student-without-details", "I-02-dangling-enrollment-class", "I-03-missing-current-enrollment", "I-04-department-identifier-mismatch", "I-05-duplicate-active-enrollment", "I-10-missing-department-workplace"],
    triggerCaptured: true,
    captureMode: "TRIGGER",
  },
  {
    domain: "students",
    name: "class_rosters",
    pk: ["id"],
    kind: "LEGACY",
    relationships: [
      { from: "student_id", to: "users", toCol: "id", kind: "LOGICAL", meaning: "roster membership (import-driven, not canonical)" },
      { from: "imported_batch_id", to: "import_batches", toCol: "id", kind: "FK", meaning: "import provenance" },
    ],
    detectors: ["I-06-class-roster-drift"],
    triggerCaptured: true,
    captureMode: "TRIGGER",
    note: "Legacy/import-driven; canonical enrollment is student_details.class_id. Drift detector flags mismatches only.",
  },
  {
    domain: "students",
    name: "class_sections",
    pk: ["section_id"],
    kind: "CONFIG",
    relationships: [
      { from: "program_code", to: "academic_branches", toCol: "program_code", kind: "LOGICAL", meaning: "section → program" },
      { from: "section_id", to: "course_offerings", toCol: "section_id", kind: "FK", meaning: "offered courses" },
    ],
    detectors: [],
    triggerCaptured: false,
    captureMode: "RECONCILE_ONLY",
    note: "No detector or trigger. Coverage gap.",
  },

  // ── FACULTY ───────────────────────────────────────────────────────────────
  {
    domain: "faculty",
    name: "faculty_assignments",
    pk: ["id"],
    kind: "CANONICAL",
    relationships: [
      { from: "faculty_id", to: "users", toCol: "id", kind: "FK", meaning: "the faculty member" },
      { from: "class_id", to: "classes", toCol: "id", kind: "FK", meaning: "assigned class" },
      { from: "subject_code", to: "subjects", toCol: "code", kind: "LOGICAL", meaning: "assigned subject" },
      { from: "assigned_by", to: "users", toCol: "id", kind: "FK", meaning: "who assigned" },
    ],
    detectors: ["I-07-cross-department-faculty-assignment", "I-11-faculty-unassigned", "I-12-faculty-subject-no-class", "I-13-faculty-subject-mismatch"],
    triggerCaptured: true,
    captureMode: "TRIGGER",
  },
  {
    domain: "faculty",
    name: "subject_faculty_wirings",
    pk: ["id"],
    kind: "CANONICAL",
    relationships: [
      { from: "faculty_id", to: "faculty_profiles", toCol: "id", kind: "FK", meaning: "faculty profile" },
      { from: "offering_id", to: "course_offerings", toCol: "id", kind: "FK", meaning: "course offering" },
    ],
    detectors: ["I-11-faculty-unassigned", "I-12-faculty-subject-no-class"],
    triggerCaptured: true,
    captureMode: "TRIGGER",
    note: "0 rows in prod. Trigger (migration 20290110) resolves wirings.faculty_id → faculty_profiles.user_id (I-11/I-12 key on the faculty user). focus=TRUE when resolvable.",
  },
  {
    domain: "faculty",
    name: "faculty_profiles",
    pk: ["id"],
    kind: "CANONICAL",
    relationships: [{ from: "id", to: "subject_faculty_wirings", toCol: "faculty_id", kind: "FK", meaning: "subject wirings" }],
    detectors: [],
    triggerCaptured: false,
    captureMode: "RECONCILE_ONLY",
  },

  // ── DEPARTMENTS ───────────────────────────────────────────────────────────
  {
    domain: "departments",
    name: "departments",
    pk: ["id"],
    kind: "CONFIG",
    relationships: [
      { from: "code", to: "classes", toCol: "department_id", kind: "LOGICAL", meaning: "classes in dept (stored as a code, D-022)" },
      { from: "code", to: "student_details", toCol: "department", kind: "LOGICAL", meaning: "students by code" },
      { from: "code", to: "subjects", toCol: "department_id", kind: "LOGICAL", meaning: "owned subjects" },
      { from: "code", to: "users", toCol: "department_id", kind: "LOGICAL", meaning: "assigned staff (code)" },
    ],
    detectors: ["I-04-department-identifier-mismatch"],
    triggerCaptured: false,
    captureMode: "RECONCILE_ONLY",
    note: "D-022 verified live: department identifiers are TEXT CODES end-to-end (users.student_details.classes.subjects all store the code); departments.id (uuid) is not used as an FK anywhere. Never join departments.id to a department column.",
  },

  // ── CLASSES ───────────────────────────────────────────────────────────────
  {
    domain: "classes",
    name: "classes",
    pk: ["id"],
    kind: "CANONICAL",
    relationships: [
      { from: "department_id", to: "departments", toCol: "code", kind: "LOGICAL", meaning: "owning department (D-022: stored as a TEXT code, not the uuid id)" },
      { from: "class_teacher_id", to: "users", toCol: "id", kind: "FK", meaning: "class teacher" },
      { from: "class_incharge_id", to: "users", toCol: "id", kind: "FK", meaning: "class in-charge" },
      { from: "id", to: "student_details", toCol: "class_id", kind: "FK", meaning: "canonical enrollment" },
    ],
    detectors: ["I-02-dangling-enrollment-class", "I-04-department-identifier-mismatch", "I-06-class-roster-drift"],
    triggerCaptured: true,
    captureMode: "TRIGGER",
    note: "Integrity trigger (migration 20290110) re-sweeps student enrollment on department/program/regulation/year/semester/lifecycle changes. focus=FALSE: issues key on the student, not the class row.",
  },

  // ── SUBJECTS / CURRICULUM / REGULATIONS ──────────────────────────────────
  {
    domain: "subjects",
    name: "subjects",
    pk: ["code"],
    kind: "CONFIG",
    relationships: [{ from: "code", to: "faculty_assignments", toCol: "subject_code", kind: "LOGICAL", meaning: "assigned to faculty/classes" }],
    detectors: ["I-13-faculty-subject-mismatch"],
    triggerCaptured: true,
    captureMode: "TRIGGER",
    note: "PK is a text CODE, not a UUID. Trigger (migration 20290110) re-sweeps faculty wirings on ownership/lifecycle change. focus=FALSE: I-13 keys on the assignment row.",
  },
  {
    domain: "subjects",
    name: "curriculum_subjects",
    pk: ["id"],
    kind: "CONFIG",
    relationships: [
      { from: "regulation_id", to: "academic_regulations", toCol: "code", kind: "LOGICAL", meaning: "regulation the course belongs to" },
      { from: "course_code", to: "subjects", toCol: "code", kind: "LOGICAL", meaning: "catalogued subject" },
    ],
    detectors: [],
    triggerCaptured: false,
    captureMode: "RECONCILE_ONLY",
    note: "No detector/trigger. Regulation→course mapping is config, not yet integrity-checked.",
  },
  {
    domain: "subjects",
    name: "academic_regulations",
    pk: ["code"],
    kind: "CONFIG",
    relationships: [
      { from: "code", to: "branch_regulation_bindings", toCol: "regulation_code", kind: "FK", meaning: "bound branches" },
      { from: "program_code", to: "academic_programs", toCol: "code", kind: "FK", meaning: "owning program" },
    ],
    detectors: [],
    triggerCaptured: false,
    captureMode: "RECONCILE_ONLY",
    note: "PK is a text CODE (JJR23, R22, …). Policy payload drives attendance/condonation gates.",
  },
  {
    domain: "subjects",
    name: "branch_regulation_bindings",
    pk: ["id"],
    kind: "CONFIG",
    relationships: [
      { from: "regulation_code", to: "academic_regulations", toCol: "code", kind: "FK", meaning: "the regulation" },
      { from: "branch_code", to: "academic_branches", toCol: "code", kind: "FK", meaning: "the branch" },
    ],
    detectors: [],
    triggerCaptured: false,
    captureMode: "RECONCILE_ONLY",
    note: "Pins a branch's admission cohorts to a regulation (scope_mode SINGLE_BRANCH / SHARED_FIRST_YEAR / OPEN_ELECTIVE_ALL).",
  },
  {
    domain: "subjects",
    name: "course_offerings",
    pk: ["id"],
    kind: "CANONICAL",
    relationships: [
      { from: "section_id", to: "class_sections", toCol: "section_id", kind: "FK", meaning: "offered in this section" },
      { from: "regulation_id", to: "academic_regulations", toCol: "code", kind: "LOGICAL", meaning: "regulation source" },
      { from: "id", to: "timetable_slots", toCol: "offering_id", kind: "FK", meaning: "timetable slots" },
      { from: "id", to: "subject_faculty_wirings", toCol: "offering_id", kind: "FK", meaning: "faculty wirings" },
    ],
    detectors: [],
    triggerCaptured: false,
    captureMode: "RECONCILE_ONLY",
    note: "The live course registry (6 rows). Registration + timetable both hang off this.",
  },
  {
    domain: "subjects",
    name: "course_registrations",
    pk: ["id"],
    kind: "CANONICAL",
    relationships: [{ from: "window_id", to: "allocation_windows", toCol: "window_id", kind: "FK", meaning: "registration window" }],
    detectors: [],
    triggerCaptured: false,
    captureMode: "RECONCILE_ONLY",
    note: "0 rows in prod. HOD-side registration records.",
  },
  {
    domain: "subjects",
    name: "student_course_registrations",
    pk: ["id"],
    kind: "CANONICAL",
    relationships: [
      { from: "student_id", to: "users", toCol: "id", kind: "FK", meaning: "the student" },
      { from: "course_offering_id", to: "course_offerings", toCol: "id", kind: "FK", meaning: "the course" },
      { from: "regulation_id", to: "academic_regulations", toCol: "code", kind: "LOGICAL", meaning: "regulation in force" },
      { from: "advisor_approved_by", to: "users", toCol: "id", kind: "FK", meaning: "advisor approval" },
      { from: "hod_approved_by", to: "users", toCol: "id", kind: "FK", meaning: "HOD approval" },
    ],
    detectors: [],
    triggerCaptured: false,
    captureMode: "RECONCILE_ONLY",
    note: "The student→course registration table (1 row). Advisor→HOD→academic approval chain lives here.",
  },
  {
    domain: "subjects",
    name: "course_enrollments",
    pk: ["enrollment_id"],
    kind: "CANONICAL",
    relationships: [
      { from: "student_id", to: "users", toCol: "id", kind: "FK", meaning: "enrolled student" },
      { from: "offering_id", to: "course_offerings", toCol: "id", kind: "FK", meaning: "enrolled course" },
      { from: "section_id", to: "class_sections", toCol: "section_id", kind: "FK", meaning: "section" },
    ],
    detectors: [],
    triggerCaptured: false,
    captureMode: "RECONCILE_ONLY",
  },

  // ── TIMETABLES ────────────────────────────────────────────────────────────
  {
    domain: "timetables",
    name: "timetable_slots",
    pk: ["id"],
    kind: "CANONICAL",
    relationships: [
      { from: "section_id", to: "class_sections", toCol: "section_id", kind: "FK", meaning: "section" },
      { from: "offering_id", to: "course_offerings", toCol: "id", kind: "FK", meaning: "course taught" },
    ],
    detectors: ["I-14-duplicate-active-slot"],
    triggerCaptured: true,
    captureMode: "TRIGGER",
    note: "0 rows in prod; I-14 has nothing to detect until slots are scheduled. Trigger (migration 20290110) on offering/section/day/period/room/lifecycle. focus=TRUE (I-14 keys on the slot).",
  },
  {
    domain: "timetables",
    name: "class_periods",
    pk: ["id"],
    kind: "CANONICAL",
    relationships: [
      { from: "class_id", to: "classes", toCol: "id", kind: "FK", meaning: "the class" },
      { from: "faculty_id", to: "users", toCol: "id", kind: "FK", meaning: "period faculty" },
    ],
    detectors: ["I-15-attendance-session-no-timetable-source"],
    triggerCaptured: true,
    captureMode: "TRIGGER",
    note: "Authoritative attendance source. Trigger (migration 20290110) on class/faculty/period/day/slot_status/substitute. focus=FALSE: I-15 keys on the attendance record, not the period.",
  },

  // ── PERIODS ───────────────────────────────────────────────────────────────
  {
    domain: "periods",
    name: "class_periods",
    pk: ["id"],
    kind: "CANONICAL",
    relationships: [
      { from: "class_id", to: "classes", toCol: "id", kind: "FK", meaning: "class" },
      { from: "faculty_id", to: "users", toCol: "id", kind: "FK", meaning: "faculty" },
    ],
    detectors: ["I-15-attendance-session-no-timetable-source"],
    triggerCaptured: true,
    captureMode: "TRIGGER",
    note: "Same class_periods table as the timetables domain; trigger shared (migration 20290110).",
  },

  // ── ATTENDANCE ────────────────────────────────────────────────────────────
  {
    domain: "attendance",
    name: "attendance_records",
    pk: ["id"],
    kind: "CANONICAL",
    relationships: [
      { from: "person_id", to: "users", toCol: "id", kind: "FK", meaning: "who" },
      { from: "class_id", to: "classes", toCol: "id", kind: "FK", meaning: "class context" },
    ],
    detectors: ["I-15-attendance-session-no-timetable-source"],
    triggerCaptured: true,
    captureMode: "TRIGGER",
    note: "Trigger (migration 20290110) on class/period/status/direction. focus=TRUE (I-15 keys on the attendance record id).",
  },
  {
    domain: "attendance",
    name: "attendance_daily",
    pk: ["id"],
    kind: "DERIVED",
    relationships: [{ from: "class_id", to: "classes", toCol: "id", kind: "FK", meaning: "class" }],
    detectors: [],
    triggerCaptured: false,
    captureMode: "RECONCILE_ONLY",
    note: "Daily rollup; no dedicated detector.",
  },

  // ── HOSTEL ────────────────────────────────────────────────────────────────
  {
    domain: "hostel",
    name: "hostel_room_allotments",
    pk: ["id"],
    kind: "CANONICAL",
    relationships: [
      { from: "student_id", to: "users", toCol: "id", kind: "FK", meaning: "allocated student" },
      { from: "room_number", to: "hostel_rooms", toCol: "room_number", kind: "LOGICAL", meaning: "room (logical, not a physical FK)" },
    ],
    detectors: ["I-09-hostel-allocation-orphan"],
    triggerCaptured: true,
    captureMode: "TRIGGER",
    note: "Trigger (migration 20290110) on student/room/block/vacated_at. focus=TRUE (I-09 keys on the allotment id).",
  },
  {
    domain: "hostel",
    name: "hostel_rooms",
    pk: ["id"],
    kind: "CANONICAL",
    relationships: [
      { from: "building_id", to: "hostel_buildings", toCol: "id", kind: "FK", meaning: "building" },
      { from: "warden_id", to: "users", toCol: "id", kind: "FK", meaning: "warden" },
    ],
    detectors: [],
    triggerCaptured: false,
    captureMode: "RECONCILE_ONLY",
  },
  {
    domain: "hostel",
    name: "hostel_buildings",
    pk: ["id"],
    kind: "CONFIG",
    relationships: [{ from: "id", to: "hostel_rooms", toCol: "building_id", kind: "FK", meaning: "rooms" }],
    detectors: [],
    triggerCaptured: false,
    captureMode: "RECONCILE_ONLY",
  },

  // ── COMPLAINTS ────────────────────────────────────────────────────────────
  {
    domain: "complaints",
    name: "complaints",
    pk: ["id"],
    kind: "CANONICAL",
    relationships: [
      { from: "raised_by", to: "users", toCol: "id", kind: "FK", meaning: "raiser" },
      { from: "current_owner_id", to: "users", toCol: "id", kind: "FK", meaning: "current owner" },
      { from: "category_code", to: "complaint_categories", toCol: "code", kind: "FK", meaning: "category" },
    ],
    detectors: [],
    triggerCaptured: false,
    captureMode: "RECONCILE_ONLY",
    note: "Registry entry with ZERO detectors — status-consistency checks not yet implemented.",
  },
];

export function tablesForDomain(domain: DomainId): IntegrityTableEntry[] {
  return TABLE_REGISTRY.filter((t) => t.domain === domain);
}
