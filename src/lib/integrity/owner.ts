// src/lib/integrity/owner.ts
// Role-based owner resolution for integrity issues (audit 2026-12-29, spec §3/§8).
//
// A DETECTED issue is routed to a role + canonical scope that is AUTHORIZED to
// correct it. Routing only computes (owner_role, owner_scope) — it NEVER grants
// any permission. The actual correction still passes the normal
// withApiChain/withMutationGuard authorization for that operation.
//
// Policy is data (a table below), not a scattered if/else tree. The canonical
// scope is a stable UUID/identifier already present in the domain (department,
// class, hostel) — never a department code used as a stand-in for an ID.

import { query } from "@/lib/postgres";
import type { IntegrityIssue } from "@/lib/integrity-center";

export interface IssueOwner {
  ownerRole: string;
  ownerScope: string | null;
  /** Why this role owns the correction (audit trail, stored on the issue). */
  rationale: string;
}

/**
 * Determine the responsible role + canonical scope for a detected issue.
 * Reads only; no writes. The entity's canonical department/class/hostel
 * scope is resolved from the LIVE domain so the assignment is scoped to the
 * record that actually exists, not to a guess.
 */
export async function resolveIssueOwner(issue: IntegrityIssue): Promise<IssueOwner> {
  switch (issue.issueId) {
    case "I-01-student-without-details":
    case "I-03-missing-current-enrollment": {
      // Student master-data / enrollment gap → Admin (academic structure).
      // Scope = the student's department when resolvable, else system-wide.
      const u = issue.affected.userId as string | undefined;
      const dept = await scopeDepartment(u);
      return {
        ownerRole: "admin",
        ownerScope: dept,
        rationale: "Student has no/insufficient academic record; admin owns academic master data + enrollment mapping.",
      };
    }
    case "I-02-dangling-enrollment-class":
    case "I-05-duplicate-active-enrollment": {
      // Enrollment integrity (wrong class link / duplicate) → Admin, escalating
      // to principal for reassignment approval (transfer/re-entry is never auto).
      const u = issue.affected.userId as string | undefined;
      const dept = await scopeDepartment(u);
      return {
        ownerRole: "admin",
        ownerScope: dept,
        rationale: "Enrollment must point at a single live class; admin reconciles, principal approves reassignment.",
      };
    }
    case "I-04-department-identifier-mismatch": {
      // Department identity is a system-level canonical-data problem → SysAdmin
      // for the technical mapping; admin for the academic side. Route to admin
      // (academic mapping owner) with the department as scope.
      const u = issue.affected.userId as string | undefined;
      const dept = u ? await scopeDepartment(u) : null;
      return {
        ownerRole: "admin",
        ownerScope: dept,
        rationale: "Department code/UUID inconsistency is an academic-mapping correction owned by admin; technical FK normalization is a separate sysadmin track.",
      };
    }
    case "I-06-class-roster-drift": {
      // Legacy import table diverging from canonical enrollment → Admin.
      const student = (issue.affected.studentId as string | undefined) ?? undefined;
      const dept = await scopeDepartment(student);
      return {
        ownerRole: "admin",
        ownerScope: dept,
        rationale: "class_rosters is a secondary import index; admin reconciles it to the canonical student_details.class_id link.",
      };
    }
    case "I-07-cross-department-faculty-assignment": {
      // Faculty assigned outside their department → HOD of the class's
      // department (department-level relationship owner).
      const classDept = (issue.affected.classDepartment as string) || null;
      return {
        ownerRole: "hod",
        ownerScope: classDept,
        rationale: "Cross-department faculty assignment is a department-level relationship; the class's HOD owns it within their department.",
      };
    }
    case "I-08-stale-outbox-event": {
      // Technical pipeline failure → SysAdmin.
      return {
        ownerRole: "sysadmin",
        ownerScope: null,
        rationale: "Outbox relay / consumer failure is a system-level technical issue owned by sysadmin.",
      };
    }
    case "I-09-hostel-allocation-orphan": {
      // Hostel relationship → warden for the student's hostel block when
      // resolvable; admin fallback otherwise.
      const student = (issue.affected.studentId as string | undefined) ?? undefined;
      const block = student ? await scopeHostelBlock(student) : null;
      return {
        ownerRole: block ? "hostel_manager" : "admin",
        ownerScope: block,
        rationale: "Stale hostel allocation is an optional hostel relationship; the authorized hostel manager (or admin fallback) corrects it. Academic visibility is unaffected.",
      };
    }
    case "I-10-missing-department-workplace": {
      // Person without any resolvable department/workplace. There is no
      // department to scope to, so this is system-wide admin-owned master
      // data: the department mapping must come from the import source.
      const u = issue.affected.userId as string | undefined;
      return {
        ownerRole: "admin",
        ownerScope: null,
        rationale: `Person ${u ?? "(unknown)"} has no resolvable department/workplace; admin owns the department master-data mapping.`,
      };
    }
    case "I-16-hosteller-without-allocation":
    case "I-17-dayscholar-with-active-allocation": {
      // Residence relationship → hostel_manager of the student's hostel block
      // when resolvable; admin fallback otherwise. (`warden` was removed as a
      // role — the live holder is hostel_manager / deputy_warden.)
      const student = (issue.affected.userId as string | undefined) ?? undefined;
      const block = student ? await scopeHostelBlock(student) : null;
      return {
        ownerRole: block ? "hostel_manager" : "admin",
        ownerScope: block,
        rationale:
          "Residence category vs allocation is a hostel relationship; the block's hostel_manager (or admin fallback when no block is resolvable) corrects it. Never auto-allocated.",
      };
    }
    case "I-18-hostel-allotment-invalid-room": {
      // Hostel structural configuration → hostel_manager scoped to the block.
      const student = (issue.affected.studentId as string | undefined) ?? undefined;
      const block = student ? await scopeHostelBlock(student) : null;
      return {
        ownerRole: block ? "hostel_manager" : "admin",
        ownerScope: block,
        rationale:
          "An allotment pointing to a non-existent room is a hostel structural correction; the block's hostel_manager (or admin when unscoped) fixes the allocation or the room catalogue.",
      };
    }
    case "I-19-complaint-dangling-student": {
      // Complaint data correction → the existing complaint owner / complaint
      // administration (admin). Scope is the complaint, not a person.
      return {
        ownerRole: "admin",
        ownerScope: null,
        rationale:
          "A complaint referencing a nonexistent student is complaint-master-data correction owned by the complaint administrator (admin).",
      };
    }
    case "I-20-no-attendance-context": {
      // Attendance pipeline / eligibility context → sysadmin for the technical
      // side (no sessions attributed); the academic side is admin-owned.
      // Informational rule: route to sysadmin because the fix (if any) is in
      // the attendance take/attribution pipeline, not in student master data.
      return {
        ownerRole: "sysadmin",
        ownerScope: null,
        rationale:
          "Missing attendance context for an enrolled student is an attendance-pipeline question (no sessions taken vs attribution failure); sysadmin investigates, admin owns any master-data gap found.",
      };
    }
    case "I-11-faculty-unassigned":
    case "I-12-faculty-subject-no-class": {
      // Floating faculty (no subject wiring / no class) → the faculty's HOD
      // owns academic wiring within their department; admin when the
      // department cannot be resolved.
      const u = issue.affected.facultyId as string | undefined;
      const dept = u ? await scopeDepartment(u) : null;
      return {
        ownerRole: dept ? "hod" : "admin",
        ownerScope: dept,
        rationale: "Missing subject/class wiring is a department-level academic relationship; the faculty's HOD wires it (admin when no department resolves).",
      };
    }
    case "I-13-faculty-subject-mismatch": {
      // Cross-department subject assignment → HOD of the SUBJECT's
      // department (the owning department of the mis-wired subject).
      const subjectDept = (issue.affected.subjectDept as string | undefined) ?? null;
      return {
        ownerRole: subjectDept ? "hod" : "admin",
        ownerScope: subjectDept,
        rationale: "The subject's owning HOD confirms the department mapping; cross-department wiring needs that department's decision.",
      };
    }
    case "I-14-duplicate-active-slot": {
      // Competing slots → HOD of the section's department.
      const section = issue.affected.sectionId as string | undefined;
      const dept = section ? await scopeSectionDepartment(section) : null;
      return {
        ownerRole: dept ? "hod" : "admin",
        ownerScope: dept,
        rationale: "Slot ownership is departmental (section → department); the HOD keeps exactly one authoritative slot per period.",
      };
    }
    case "I-15-attendance-session-no-timetable-source": {
      // Sourceless attendance session → HOD of the class's department
      // schedules the missing class_periods entry.
      const cls = issue.affected.classId as string | undefined;
      const dept = cls ? await scopeClassDepartment(cls) : null;
      return {
        ownerRole: dept ? "hod" : "admin",
        ownerScope: dept,
        rationale: "The missing timetable source is scheduled by the class's HOD; attendance cannot be validated without it.",
      };
    }
    default: {
      // Unknown rule → never silently drop. Route to the escalation role with
      // no scope so it surfaces as an unassigned-ownership issue for sysadmin.
      return {
        ownerRole: "sysadmin",
        ownerScope: null,
        rationale: `No owner policy for rule ${issue.issueId}; escalated to sysadmin as an ownership-gap issue (never dropped).`,
      };
    }
  }
}

async function scopeDepartment(userId: string | undefined): Promise<string | null> {
  if (!userId) return null;
  // D-022: department identifiers are TEXT CODES end-to-end (users.department_id
  // is a code, NOT a uuid; departments.id is the only uuid in the chain).
  // Return the code; never join uuids to codes.
  const r = await query<{ dept: string | null }>(
    `SELECT COALESCE(NULLIF(BTRIM(sd.department), ''), NULLIF(BTRIM(u.department_id), '')) AS dept
       FROM public.users u
       LEFT JOIN public.student_details sd ON sd.user_id = u.id
      WHERE u.id = $1::uuid`,
    [userId],
  );
  const d = r.rows[0]?.dept?.trim();
  return d && d.length > 0 ? d : null;
}

/** Canonical hostel block for a student (student_details.hostel_block). */
async function scopeHostelBlock(userId: string | undefined): Promise<string | null> {
  if (!userId) return null;
  const r = await query<{ block: string | null }>(
    `SELECT NULLIF(hostel_block, '') AS block FROM public.student_details WHERE user_id = $1::uuid`,
    [userId],
  );
  const b = r.rows[0]?.block?.trim();
  return b && b.length > 0 ? b : null;
}

/** Canonical department for a section (class_sections → program_code → departments.code). */
async function scopeSectionDepartment(sectionId: string | undefined): Promise<string | null> {
  if (!sectionId) return null;
  const r = await query<{ dept: string | null }>(
    `SELECT COALESCE(d.code, c.program_code) AS dept
       FROM public.class_sections c
       LEFT JOIN public.departments d ON d.code = c.program_code
      WHERE c.section_id = $1::uuid
      LIMIT 1`,
    [sectionId],
  );
  const d = r.rows[0]?.dept?.trim();
  return d && d.length > 0 ? d : null;
}

/** Canonical department for a class (classes.department_id → code via departments). */
async function scopeClassDepartment(classId: string | undefined): Promise<string | null> {
  if (!classId) return null;
  const r = await query<{ dept: string | null }>(
    `SELECT NULLIF(c.department_id::text, '') AS dept
       FROM public.classes c
      WHERE c.id = $1::uuid`,
    [classId],
  );
  const d = r.rows[0]?.dept?.trim();
  return d && d.length > 0 ? d : null;
}

/**
 * The set of issues that represent a missing REQUIRED relationship for a
 * freshly-inserted person (the acceptance-condition case): identity exists but
 * the required academic relationships do not.
 */
export const REQUIRED_RELATIONSHIP_RULES: ReadonlySet<string> = new Set([
  "I-01-student-without-details",
  "I-03-missing-current-enrollment",
  "I-10-missing-department-workplace",
  "I-11-faculty-unassigned",
]);
