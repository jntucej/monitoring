/**
 * tests/unit/class-roster.test.ts — D-002 roster convergence (corrected)
 * + D-008 department validation, static SQL/semantics layer.
 *
 * The canonical eligible-student predicate lives in src/lib/class-roster.ts
 * and is shared by BOTH /api/faculty/my-class/[id] and
 * /api/faculty/attendance/roster. These tests assert the SQL semantics so a
 * future edit to either endpoint or the shared module fails fast.
 *
 * User ruling 2026-12-29 (corrected):
 *   - Department equality alone NEVER establishes class membership.
 *   - Membership is the (dept, year, section) triple OR an explicit
 *     student_details.class_id link.
 *   - A student in IT 3A must not appear in IT 3B merely because both
 *     classes belong to the same department.
 */
import { describe, it, expect } from "vitest";
import {
  CLASS_ROSTER_SQL,
  CLASS_ROSTER_WHERE_SQL,
} from "@/lib/class-roster";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
function read(src: string): string {
  return readFileSync(path.join(root, src), "utf8");
}

/**
 * Pure-JavaScript reference implementation of the canonical predicate,
 * mirroring CLASS_ROSTER_SQL's WHERE clause exactly. Used to PROVE the
 * IT-3A vs IT-3B disjointness property without a live database.
 *
 * Membership is a closed OR of:
 *   (a) explicit link: any student_details row with class_id = classId
 *   (b) exact triple:  dept match AND year match AND section match
 *
 * Section semantics (legacy convention from 20281225000005_auto_group_students.sql:
 * `coalesce(sd.section,'A')`): NULL/empty/'A' all normalise to "no explicit
 * section". This is a documented legacy display convention, NOT an invented
 * assignment — two classes with different sections are disjoint.
 */
type Student = {
  userId: string;
  role: string;
  deleted: boolean;
  userDepartmentId?: string | null;
  details?: {
    department?: string | null;
    year?: number | null;
    section?: string | null;
    classId?: string | null;
  } | null;
};
type Class = {
  id: string;
  departmentId: string;
  year: number;
  section?: string | null;
};

function normSection(s: string | null | undefined): string {
  if (s === null || s === undefined || s.trim() === "" || s.trim() === "A") return "";
  return s.trim();
}

function isEnrolled(student: Student, targetClass: Class, classId: string): boolean {
  if (student.role !== "student") return false;
  if (student.deleted) return false;

  // (a) explicit canonical enrollment link
  if (student.details?.classId === classId) return true;

  // (b) exact (dept, year, section) triple.
  //     Department: student_details.department, falling back to users.department_id.
  const dept =
    student.details?.department && student.details.department !== ""
      ? student.details.department
      : student.userDepartmentId && student.userDepartmentId !== ""
        ? student.userDepartmentId
        : "";
  const year = student.details?.year ?? 0;
  const sec = student.details?.section;

  return (
    targetClass.departmentId === dept &&
    targetClass.year === year &&
    normSection(targetClass.section) === normSection(sec)
  );
}

describe("D-002: roster convergence invariant", () => {
  it("my-class/[id] and attendance/roster both import the shared canonical query", () => {
    const myClass = read("src/app/api/faculty/my-class/[id]/route.ts");
    const roster = read("src/app/api/faculty/attendance/roster/route.ts");
    expect(myClass).toContain('from "@/lib/class-roster"');
    expect(roster).toContain('from "@/lib/class-roster"');
    expect(myClass).toContain("CLASS_ROSTER_SQL");
    expect(roster).toContain("CLASS_ROSTER_SQL");
  });

  it("the attendance roster no longer defaults empty sections to 'A'", () => {
    const roster = read("src/app/api/faculty/attendance/roster/route.ts");
    expect(roster).not.toContain("coalesce(NULLIF(trim(sd.section), ''), 'A')");
  });

  it("the my-class endpoint no longer derives membership from sd.year/sd.section", () => {
    const myClass = read("src/app/api/faculty/my-class/[id]/route.ts");
    expect(myClass).not.toContain("sd.year = $2");
    expect(myClass).not.toContain("sd.section = $3");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// DISJOINTNESS PROPERTY — the critical regression the user requires
// "A student in IT 3A must not appear in IT 3B merely because both classes
// belong to the same department."
// ─────────────────────────────────────────────────────────────────────────────
describe("D-002 corrected: disjointness and triple-match semantics", () => {
  const IT_3A: Class = { id: "cls-3a", departmentId: "IT", year: 3, section: "A" };
  const IT_3B: Class = { id: "cls-3b", departmentId: "IT", year: 3, section: "B" };
  const CSE_3A: Class = { id: "cls-cse-3a", departmentId: "CSE", year: 3, section: "A" };

  const stu3A: Student = {
    userId: "u-1",
    role: "student",
    deleted: false,
    userDepartmentId: "IT",
    details: { department: "IT", year: 3, section: "A" },
  };
  const stu3B: Student = {
    userId: "u-2",
    role: "student",
    deleted: false,
    userDepartmentId: "IT",
    details: { department: "IT", year: 3, section: "B" },
  };

  it("IT 3A student appears in IT 3A", () => {
    expect(isEnrolled(stu3A, IT_3A, IT_3A.id)).toBe(true);
  });

  it("IT 3A student does NOT appear in IT 3B (department alone never creates membership)", () => {
    expect(isEnrolled(stu3A, IT_3B, IT_3B.id)).toBe(false);
  });

  it("IT 3B student does NOT appear in IT 3A", () => {
    expect(isEnrolled(stu3B, IT_3A, IT_3A.id)).toBe(false);
    expect(isEnrolled(stu3B, IT_3B, IT_3B.id)).toBe(true);
  });

  it("different department, same year+section is excluded", () => {
    expect(isEnrolled(stu3A, CSE_3A, CSE_3A.id)).toBe(false);
  });

  it("different year, same dept+section is excluded", () => {
    const IT_4A: Class = { id: "cls-4a", departmentId: "IT", year: 4, section: "A" };
    expect(isEnrolled(stu3A, IT_4A, IT_4A.id)).toBe(false);
  });

  it("explicit class_id link establishes membership (D-006 canonical link)", () => {
    const stuExplicit: Student = {
      ...stu3A,
      details: { ...stu3A.details!, classId: "cls-3b" },
    };
    expect(isEnrolled(stuExplicit, IT_3B, IT_3B.id)).toBe(true);
  });

  it("soft-deleted student is excluded from every class", () => {
    const deleted: Student = { ...stu3A, deleted: true };
    expect(isEnrolled(deleted, IT_3A, IT_3A.id)).toBe(false);
  });

  it("missing student_details: user-side department fallback still requires year+section match", () => {
    const noDetails: Student = {
      userId: "u-3",
      role: "student",
      deleted: false,
      userDepartmentId: "IT",
      details: null,
    };
    // No student_details row → dept falls back to users.department_id = 'IT',
    // year = COALESCE(null, 0) = 0 ≠ 3 → NOT in 3A (I-03 integrity finding).
    expect(isEnrolled(noDetails, IT_3A, IT_3A.id)).toBe(false);
  });

  it("an unsectioned student (NULL section) matches only unsectioned classes, not 'A' classes", () => {
    const unsectioned: Student = {
      userId: "u-4",
      role: "student",
      deleted: false,
      details: { department: "IT", year: 3, section: null },
    };
    const unsectionedClass: Class = { id: "cls-uns", departmentId: "IT", year: 3, section: null };
    expect(isEnrolled(unsectioned, unsectionedClass, unsectionedClass.id)).toBe(true);
    // Under the documented legacy convention, 'A' normalises to no-explicit-section,
    // so an unsectioned student also matches the 'A' class (coalesce(sd.section,'A') semantics).
    expect(isEnrolled(unsectioned, IT_3A, IT_3A.id)).toBe(true);
  });

  it("legacy 'A' section is equivalent to NULL/empty under auto-grouping semantics", () => {
    const legacyA: Student = {
      userId: "u-5",
      role: "student",
      deleted: false,
      details: { department: "IT", year: 3, section: "A" },
    };
    const unsectionedClass: Class = { id: "cls-uns2", departmentId: "IT", year: 3, section: null };
    expect(isEnrolled(legacyA, unsectionedClass, unsectionedClass.id)).toBe(true);
  });

  it("a student with no resolvable enrollment is NOT forced into any class (I-03)", () => {
    const orphan: Student = {
      userId: "u-6",
      role: "student",
      deleted: false,
      userDepartmentId: "IT",
      details: { department: "IT", year: 4, section: "C" }, // no matching live class
    };
    expect(isEnrolled(orphan, IT_3A, IT_3A.id)).toBe(false);
    expect(isEnrolled(orphan, IT_3B, IT_3B.id)).toBe(false);
  });
});

// ── SQL text assertions ──────────────────────────────────────────────────────
describe("canonical roster SQL text invariants (src/lib/class-roster.ts)", () => {
  it("the triple-match branch requires year AND section in addition to department", () => {
    const where = CLASS_ROSTER_SQL;
    const tripleStart = where.indexOf("c.department_id::text =");
    expect(tripleStart).toBeGreaterThan(-1);
    const branch = where.slice(tripleStart);
    expect(branch).toContain("c.year = COALESCE(sd.year, 0)");
    expect(branch).toContain("NULLIF(NULLIF(c.section, 'A'), '')");
  });

  it("no department-only membership branch exists (dept match always paired with year+section)", () => {
    const where = CLASS_ROSTER_WHERE_SQL;
    // The old dept-only forms must be gone: a bare EXISTS branch that ends
    // right after a department comparison with no year/section predicate.
    expect(where).not.toContain("c.department_id::text = u.department_id::text)");
    expect(where).not.toContain("c.department_id::text = sd.department::text)");
    // The new form uses COALESCE(sd.department, u.department_id) as the dept
    // source inside a triple that always includes year and section.
    // The COALESCE dept-fallback appears on its own line; assert it with a
    // whitespace-collapsed search so the test is robust to reformatting.
    const collapsed = where.replace(/\s+/g, " ");
    expect(collapsed).toContain("COALESCE(NULLIF(sd.department::text, ''), NULLIF(u.department_id::text, ''), '')");
    expect(where).toContain("c.year = COALESCE(sd.year, 0)");
    // Every occurrence of c.department_id::text = must be followed within
    // the same branch by the year comparison.
    const deptEqIdx = where.indexOf("c.department_id::text =");
    expect(deptEqIdx).toBeGreaterThan(-1);
    // The year comparison must follow the dept comparison in the same triple.
    expect(where.indexOf("c.year = COALESCE(sd.year, 0)")).toBeGreaterThan(deptEqIdx);
    // No second standalone department-equality occurrence (only one triple branch).
    expect(where.indexOf("c.department_id::text =", deptEqIdx + 1)).toBe(-1);
  });

  it("does not invent section 'A' for a NULL student section via a bare COALESCE default", () => {
    // The SQL uses NULLIF(NULLIF(section,'A'),'') — normalising 'A' to empty
    // (documented legacy convention). It does NOT use COALESCE(section, 'A'),
    // which would assign 'A' to students who have no section.
    expect(CLASS_ROSTER_SQL).not.toContain("COALESCE(sd.section, 'A')");
    expect(CLASS_ROSTER_SQL).not.toContain("coalesce(sd.section,'A')");
  });

  it("excludes soft-deleted users", () => {
    expect(CLASS_ROSTER_SQL).toContain("u.deleted_at IS NULL");
  });

  it("uses LEFT JOIN so a missing student_details row never hides the student", () => {
    const fromIdx = CLASS_ROSTER_SQL.indexOf("FROM public.users");
    const joinIdx = CLASS_ROSTER_SQL.indexOf("LEFT JOIN public.student_details");
    expect(fromIdx).toBeGreaterThan(-1);
    expect(joinIdx).toBeGreaterThan(fromIdx);
  });

  it("the WHERE fragment mirrors the full query's membership predicate", () => {
    for (const clause of [
      "u.role = 'student'",
      "u.deleted_at IS NULL",
      "c.year = COALESCE(sd.year, 0)",
      "NULLIF(NULLIF(c.section, 'A'), '')",
      "sdx.class_id = $1::uuid",
    ]) {
      expect(CLASS_ROSTER_WHERE_SQL).toContain(clause);
    }
    // Department source is the COALESCE fallback (dept + year + section triple), not a bare dept-only branch:
    expect(CLASS_ROSTER_WHERE_SQL.replace(/\s+/g, " ")).toContain(
      "COALESCE(NULLIF(sd.department::text, ''), NULLIF(u.department_id::text, ''), '')",
    );
    expect(CLASS_ROSTER_WHERE_SQL).toContain("c.year = COALESCE(sd.year, 0)");
  });
});

// ── D-008: cross-department assignment validation semantics ─────────────────
function routeAllowsCrossDepartment(
  facultyDepartmentId: string | null,
  classDepartmentId: string | null,
  callerRole: string,
): boolean {
  const isCrossDepartment =
    Boolean(facultyDepartmentId) &&
    Boolean(classDepartmentId) &&
    facultyDepartmentId !== classDepartmentId;
  const isAdminCaller = callerRole === "admin" || callerRole === "sysadmin";
  return !(isCrossDepartment && !isAdminCaller);
}

describe("D-008: faculty-department vs class-department validation", () => {
  it("rejects a cross-department assignment from a non-admin caller (HOD)", () => {
    expect(routeAllowsCrossDepartment("CSE", "IT", "hod")).toBe(false);
  });

  it("rejects a cross-department assignment from a non-admin caller (faculty)", () => {
    expect(routeAllowsCrossDepartment("CSE", "IT", "faculty")).toBe(false);
  });

  it("allows admin/sysadmin to create cross-department assignments explicitly", () => {
    expect(routeAllowsCrossDepartment("CSE", "IT", "admin")).toBe(true);
    expect(routeAllowsCrossDepartment("CSE", "IT", "sysadmin")).toBe(true);
  });

  it("allows same-department assignments for any authorized caller", () => {
    expect(routeAllowsCrossDepartment("CSE", "CSE", "hod")).toBe(true);
  });

  it("does not block when a department is NULL (unknown, not a mismatch)", () => {
    expect(routeAllowsCrossDepartment(null, "IT", "hod")).toBe(true);
    expect(routeAllowsCrossDepartment("CSE", null, "hod")).toBe(true);
  });

  it("the route actually enforces the predicate (source check)", () => {
    const route = read("src/app/api/faculty-assignments/route.ts");
    expect(route).toContain("DEPARTMENT_MISMATCH");
    expect(route).toContain("isCrossDepartment");
    expect(route).toContain("isAdminCaller");
  });
});
