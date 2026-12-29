// src/lib/integrity/domains.ts
// Domain-based integration & integrity registry (CEJOS Phase B).
//
// One authoritative kernel (integrity-center detectors + owner.ts routing +
// reconcile.ts + notifications + outbox) with a DOMAIN REGISTRY on top.
// Each domain is DATA here — its entity table, applicable rule families,
// relationship projection, default owner role, dependent domains to
// revalidate, and the existing correction-page destination — NOT a separate
// mini-engine. A domain with no dedicated detector yet still gets the shared
// capabilities (summary/records/issues/owners/history/verify) driven by the
// persisted integrity_issues + detector catalog; adding a detector for it is
// a registry entry + one rule, never a new endpoint tree.
//
// Correction links point at EXISTING config/workbench pages (never a
// duplicate editor). Where no dedicated page exists yet, correctionHref
// falls back to the domain workbench record view.
import type { Role } from "@/lib/roles";

export type DomainId =
  | "students"
  | "faculty"
  | "departments"
  | "classes"
  | "subjects"
  | "timetables"
  | "periods"
  | "attendance"
  | "hostel"
  | "complaints";

export type RelationshipStatus = "VALID" | "MISSING" | "INCOMPLETE" | "CONFLICT" | "STALE" | "UNKNOWN";

export interface RelationshipProjection {
  /** Stable relationship key, e.g. "department", "subjects", "class". */
  key: string;
  /** Human label for the workbench. */
  label: string;
  /** Which detector rule ids surface findings for this relationship. */
  rules: string[];
}

export interface DomainDefinition {
  id: DomainId;
  label: string;
  /** Short description shown in the hub. */
  description: string;
  /** Primary entity table (the thing this domain's records are). */
  entityTable: string;
  /** Entity PK column. */
  entityIdColumn: string;
  /** Rule families that apply to this domain (subset of I-* ids). */
  ruleIds: string[];
  /** Relationship graph the workbench inspects for one record. */
  relationships: RelationshipProjection[];
  /** Default owner role when no scoped owner resolves (escalation backstop). */
  defaultOwnerRole: Role;
  /** Roles allowed to open this domain's workbench (read + verify). */
  workbenchRoles: Role[];
  /**
   * Where a human goes to CORRECT a finding for entity `id`. A function so
   * the record id + offending rule travel with the link (context). Must
   * return an existing page — never a new editor.
   */
  correctionHref: (entityId: string, rule?: string) => string;
  /**
   * Domains that must be revalidated when THIS domain's records change
   * (dependency-aware revalidation, spec §6). e.g. a faculty change
   * revalidates timetables + classes + attendance.
   */
  dependents: DomainId[];
}

const wb = "/sysadmin/integrity-center";

export const DOMAINS: Record<DomainId, DomainDefinition> = {
  students: {
    id: "students",
    label: "Students",
    description: "Identity, enrollment, academic placement",
    entityTable: "users",
    entityIdColumn: "id",
    ruleIds: [
      "I-01-student-without-details",
      "I-02-dangling-enrollment-class",
      "I-03-missing-current-enrollment",
      "I-04-department-identifier-mismatch",
      "I-05-duplicate-active-enrollment",
      "I-10-missing-department-workplace",
    ],
    relationships: [
      { key: "identity", label: "Identity", rules: ["I-01-student-without-details"] },
      { key: "enrollment", label: "Class enrollment", rules: ["I-03-missing-current-enrollment", "I-02-dangling-enrollment-class"] },
      { key: "department", label: "Department", rules: ["I-04-department-identifier-mismatch", "I-10-missing-department-workplace"] },
      { key: "roster", label: "Roster membership", rules: ["I-05-duplicate-active-enrollment"] },
    ],
    defaultOwnerRole: "admin",
    workbenchRoles: ["admin", "sysadmin", "hod", "dean", "principal"],
    correctionHref: (id) => `${wb}/students?record=${id}`,
    dependents: ["classes", "attendance", "hostel", "timetables"],
  },

  faculty: {
    id: "faculty",
    label: "Faculty",
    description: "Department, assignments, subjects, classes",
    entityTable: "users",
    entityIdColumn: "id",
    ruleIds: [
      "I-07-cross-department-faculty-assignment",
      "I-10-missing-department-workplace",
      "I-11-faculty-subject-assignment-missing",
      "I-12-faculty-class-assignment-missing",
    ],
    relationships: [
      { key: "department", label: "Department", rules: ["I-10-missing-department-workplace"] },
      { key: "subjects", label: "Subject assignments", rules: ["I-11-faculty-subject-assignment-missing"] },
      { key: "classes", label: "Class assignments", rules: ["I-12-faculty-class-assignment-missing"] },
      { key: "timetable", label: "Timetable mapping", rules: ["I-07-cross-department-faculty-assignment"] },
    ],
    defaultOwnerRole: "hod",
    workbenchRoles: ["admin", "sysadmin", "hod", "dean", "principal", "faculty"],
    correctionHref: (id) => `/faculty/assignments?focus=${id}`,
    dependents: ["classes", "subjects", "timetables", "attendance"],
  },

  departments: {
    id: "departments",
    label: "Departments",
    description: "Department identity, codes and ownership",
    entityTable: "departments",
    entityIdColumn: "id",
    ruleIds: ["I-04-department-identifier-mismatch"],
    relationships: [
      { key: "code", label: "Canonical code vs UUID", rules: ["I-04-department-identifier-mismatch"] },
    ],
    defaultOwnerRole: "admin",
    workbenchRoles: ["admin", "sysadmin", "principal"],
    correctionHref: (id) => `${wb}/departments?record=${id}`,
    dependents: ["students", "classes", "faculty"],
  },

  classes: {
    id: "classes",
    label: "Classes",
    description: "Sections, department, student enrollment",
    entityTable: "classes",
    entityIdColumn: "id",
    ruleIds: [
      "I-02-dangling-enrollment-class",
      "I-06-class-roster-drift",
      "I-05-duplicate-active-enrollment",
    ],
    relationships: [
      { key: "department", label: "Department link", rules: ["I-02-dangling-enrollment-class"] },
      { key: "roster", label: "Canonical enrollment", rules: ["I-06-class-roster-drift"] },
      { key: "faculty", label: "Assigned faculty", rules: ["I-07-cross-department-faculty-assignment"] },
    ],
    defaultOwnerRole: "admin",
    workbenchRoles: ["admin", "sysadmin", "hod", "dean"],
    correctionHref: (id) => `${wb}/classes?record=${id}`,
    dependents: ["students", "attendance", "timetables"],
  },

  subjects: {
    id: "subjects",
    label: "Subjects",
    description: "Subject ownership and academic mapping",
    entityTable: "subjects",
    entityIdColumn: "code",
    ruleIds: ["I-13-faculty-subject-mismatch"],
    relationships: [
      { key: "department", label: "Owning department", rules: [] },
      { key: "faculty", label: "Faculty wirings", rules: ["I-13-faculty-subject-mismatch"] },
    ],
    defaultOwnerRole: "hod",
    workbenchRoles: ["admin", "sysadmin", "hod", "dean"],
    correctionHref: (id) => `${wb}/subjects?record=${encodeURIComponent(id)}`,
    dependents: ["timetables", "attendance"],
  },

  timetables: {
    id: "timetables",
    label: "Timetables",
    description: "Faculty, subject, class, period allocation",
    entityTable: "timetable_slots",
    entityIdColumn: "id",
    ruleIds: ["I-14-duplicate-active-slot", "I-07-cross-department-faculty-assignment"],
    relationships: [
      { key: "faculty", label: "Faculty mapping", rules: ["I-07-cross-department-faculty-assignment"] },
      { key: "section", label: "Section / class", rules: [] },
      { key: "period", label: "Period reference", rules: [] },
    ],
    defaultOwnerRole: "hod",
    workbenchRoles: ["admin", "sysadmin", "hod", "dean"],
    correctionHref: (id) => `/faculty/timetable?focus=${id}`,
    dependents: ["attendance", "periods"],
  },

  periods: {
    id: "periods",
    label: "Periods",
    description: "Period definitions and timetable references",
    entityTable: "class_periods",
    entityIdColumn: "id",
    ruleIds: ["I-15-attendance-session-no-timetable-source"],
    relationships: [
      { key: "class", label: "Class", rules: [] },
      { key: "faculty", label: "Period faculty", rules: [] },
      { key: "timetable", label: "Timetable slot", rules: ["I-15-attendance-session-no-timetable-source"] },
    ],
    defaultOwnerRole: "hod",
    workbenchRoles: ["admin", "sysadmin", "hod", "dean"],
    correctionHref: (id) => `${wb}/periods?record=${id}`,
    dependents: ["attendance"],
  },

  attendance: {
    id: "attendance",
    label: "Attendance",
    description: "Session eligibility, records and calculations",
    entityTable: "attendance_records",
    entityIdColumn: "id",
    ruleIds: ["I-15-attendance-session-no-timetable-source"],
    relationships: [
      { key: "session", label: "Timetable source", rules: ["I-15-attendance-session-no-timetable-source"] },
      { key: "roster", label: "Class roster", rules: [] },
    ],
    defaultOwnerRole: "faculty",
    workbenchRoles: ["admin", "sysadmin", "hod", "faculty"],
    correctionHref: (id) => `${wb}/attendance?record=${id}`,
    dependents: ["classes", "timetables"],
  },

  hostel: {
    id: "hostel",
    label: "Hostel",
    description: "Residence, allocation, blocks and rooms",
    entityTable: "hostel_room_allotments",
    entityIdColumn: "id",
    ruleIds: ["I-09-hostel-allocation-orphan"],
    relationships: [
      { key: "room", label: "Room reference", rules: ["I-09-hostel-allocation-orphan"] },
      { key: "student", label: "Allocated student", rules: ["I-09-hostel-allocation-orphan"] },
      { key: "warden", label: "Warden scope", rules: [] },
    ],
    defaultOwnerRole: "hostel_manager",
    workbenchRoles: ["admin", "sysadmin", "principal", "dean", "deputy_warden", "hostel_manager"],
    correctionHref: (id) => `/admin/hostel-structure?focus=${id}`,
    dependents: ["students"],
  },

  complaints: {
    id: "complaints",
    label: "Complaints",
    description: "Student relationships and status consistency",
    entityTable: "complaints",
    entityIdColumn: "id",
    ruleIds: [],
    relationships: [
      { key: "raised_by", label: "Raiser identity", rules: [] },
      { key: "on_behalf", label: "On-behalf target", rules: [] },
      { key: "status", label: "Status consistency", rules: [] },
    ],
    defaultOwnerRole: "admin",
    workbenchRoles: ["admin", "sysadmin", "principal", "dean"],
    correctionHref: (id) => `${wb}/complaints?record=${id}`,
    dependents: [],
  },
};

export const DOMAIN_IDS = Object.keys(DOMAINS) as DomainId[];

export function getDomain(id: string): DomainDefinition | undefined {
  return DOMAINS[id as DomainId];
}

/**
 * Dependency revalidation map (spec §6): when a domain's records change,
 * which OTHER domains' detectors should run. Derived from each domain's
 * `dependents`. Inverted into "changedDomain -> affected domains".
 */
export function revalidateTargets(changed: DomainId): DomainId[] {
  const targets = new Set<DomainId>();
  for (const d of DOMAIN_IDS) {
    if (DOMAINS[d].dependents.includes(changed)) targets.add(d);
  }
  return [...targets];
}
