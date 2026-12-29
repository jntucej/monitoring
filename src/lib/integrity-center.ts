/**
 * CEJOS Integrity Center — read-only academic data-integrity rules.
 *
 * Extends the existing `academic_hierarchy_guard` infrastructure
 * (database/migrations/20281231000001_academic_hierarchy_guard.sql:
 *  delete_guard / safe_delete_* / backup_snapshots). It adds DETECTION
 * only: stable issue IDs, severity, affected record IDs, evidence,
 * recommended correction, and verification state.
 *
 * Hard rules (audit 2026-12-29, ruling: no automatic repair of ambiguous
 * records):
 *   - Every detector returns rows; it never writes.
 *   - `fixable: false` unless the correction is deterministic AND approval-
 *     gated (transfer/reassign/promotion are NEVER auto-fixable here).
 *   - A finding is "resolved" only when the detector no longer returns the
 *     row; status is recomputed, not stored-as-truth.
 *
 * Canonical enrollment relationship (Stage A ruling):
 *   student_details.class_id → classes.id
 * `class_rosters` is legacy/import-driven and is NOT consulted here except
 * to flag membership drift (class_rosters row without the canonical link).
 *
 * NULL section semantics: a NULL/empty section is "unsectioned" — a
 * legitimate state, NOT an error. Detectors must not require a section.
 */
import { query } from "@/lib/postgres";

export interface IntegrityIssue {
  /** Stable rule ID: I-<n>-<slug>. Deterministic; safe to store/dedupe. */
  issueId: string;
  rule: string;
  severity: "critical" | "high" | "medium" | "low";
  entity: string;
  /** Affected record ids (one row per issue instance). */
  affected: Record<string, unknown>;
  expected: string;
  actual: string;
  evidence: string;
  affectedModules: string[];
  recommendedCorrection: string;
  /** True only for deterministic, approval-gated corrections. */
  fixable: boolean;
  approvalRequired: "none" | "admin" | "principal";
  detectionTimestamp: string;
}

/**
 * Run every detector and return all open issues, sorted critical-first.
 * Read-only: each SELECT below only.
 */
export async function runIntegrityDetection(): Promise<IntegrityIssue[]> {
  const now = new Date().toISOString();
  const issues: IntegrityIssue[] = [];
  const base = { detectionTimestamp: now };

  // ── I-01 (critical) students with no student_details row (D-001) ────────
  {
    const r = await query<{ user_id: string; name: string | null; unique_id: string | null }>(
      `SELECT u.id::text AS user_id, u.name, u.unique_id
         FROM public.users u
        WHERE u.role = 'student'
          AND u.deleted_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM public.student_details sd WHERE sd.user_id = u.id)`
    );
    for (const row of r.rows) {
      issues.push({
        ...base,
        issueId: "I-01-student-without-details",
        rule: "every active student must have exactly one student_details row",
        severity: "critical",
        entity: "user/students",
        affected: { userId: row.user_id, name: row.name, uniqueId: row.unique_id },
        expected: "student_details.user_id = <student>",
        actual: "no student_details row",
        evidence:
          "Missing academic record: class membership, roll, year and section are all derived from student_details; this student is invisible to every roster path.",
        affectedModules: ["faculty rosters", "attendance", "class lists", "principal people register"],
        recommendedCorrection:
          "Create the student_details row (department, year, section, class_id) from the admission/import source of record. Approval-gated: never auto-create.",
        fixable: false,
        approvalRequired: "principal",
      });
    }
  }

  // ── I-02 (high) student_details.class_id dangling or missing for enrolled students
  {
    const r = await query<{ user_id: string; roll: string | null }>(
      `SELECT sd.user_id::text, sd.roll
         FROM public.student_details sd
        WHERE COALESCE(sd.lifecycle_status,'CURRENT') NOT IN ('DELETED','GRADUATED','ALUMNI')
          AND sd.class_id IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM public.classes c WHERE c.id = sd.class_id)`
    );
    for (const row of r.rows) {
      issues.push({
        ...base,
        issueId: "I-02-dangling-enrollment-class",
        rule: "student_details.class_id must reference a live class",
        severity: "high",
        entity: "student_details",
        affected: { userId: row.user_id, roll: row.roll },
        expected: "class_id → classes.id (existing)",
        actual: "class_id → missing class",
        evidence: "Enrollment points at a deleted/never-created class; the student has no current enrollment target.",
        affectedModules: ["rosters", "attendance", "auto-grouping"],
        recommendedCorrection:
          "Point class_id at the correct live class (transfer/re-entry) or clear it if the student is unenrolled. Approval-gated.",
        fixable: false,
        approvalRequired: "admin",
      });
    }
  }

  // ── I-03 (high) student_details missing class_id (no current enrollment)
  {
    const r = await query<{ user_id: string; roll: string | null; department: string | null; year: number | null; section: string | null }>(
      `SELECT sd.user_id::text, sd.roll, sd.department, sd.year, sd.section
         FROM public.student_details sd
         JOIN public.users u ON u.id = sd.user_id AND u.role = 'student' AND u.deleted_at IS NULL
        WHERE COALESCE(sd.lifecycle_status,'CURRENT') NOT IN ('DELETED','GRADUATED','ALUMNI')
          AND sd.class_id IS NULL
          AND NOT EXISTS (
                SELECT 1 FROM public.classes c
                 -- Triple match mirrors CLASS_ROSTER_SQL / CLASS_ROSTER_WHERE_SQL
                 -- exactly: dept falls back from student_details.department to
                 -- users.department_id, year uses COALESCE(sd.year, 0), section
                 -- normalises 'A' <=> NULL/empty so unsectioned is not split from 'A'.
                 WHERE c.department_id::text =
                         COALESCE(NULLIF(sd.department::text, ''), NULLIF(u.department_id::text, ''), '')
                   AND c.year = COALESCE(sd.year, 0)
                   AND (
                        (NULLIF(NULLIF(c.section, 'A'), '') IS NULL
                         AND COALESCE(NULLIF(sd.section, 'A'), '') = '')
                        OR
                        (NULLIF(NULLIF(c.section, 'A'), '') IS NOT NULL
                         AND NULLIF(NULLIF(sd.section, 'A'), '') = NULLIF(NULLIF(c.section, 'A'), ''))
                      )
              )`
    );
    for (const row of r.rows) {
      issues.push({
        ...base,
        issueId: "I-03-missing-current-enrollment",
        rule: "every active student resolves to exactly one current class",
        severity: "high",
        entity: "student_details",
        affected: {
          userId: row.user_id,
          roll: row.roll,
          department: row.department,
          year: row.year,
          section: row.section,
        },
        expected: "class_id set, or a matching live class by (dept, year, section)",
        actual: "no class_id and no matching live class",
        evidence: "Student has no resolvable current enrollment; rosters built from class membership will not surface them.",
        affectedModules: ["rosters", "attendance", "principal people register"],
        recommendedCorrection:
          "Assign the student to the correct class (enrollment/transfer) — approval-gated, deterministic only when the target class is unambiguous.",
        fixable: false,
        approvalRequired: "admin",
      });
    }
  }

  // ── I-04 (medium) department identifier mismatch (D-022/D-023)
  // users.department_id (canonical UUID when set) vs student_details.department (code or UUID)
  {
    const r = await query<{ user_id: string; user_dept: string; details_dept: string }>(
      `SELECT sd.user_id::text,
              u.department_id::text AS user_dept,
              sd.department::text AS details_dept
         FROM public.student_details sd
         JOIN public.users u ON u.id = sd.user_id AND u.role = 'student' AND u.deleted_at IS NULL
        WHERE COALESCE(sd.lifecycle_status,'CURRENT') NOT IN ('DELETED','GRADUATED','ALUMNI')
          AND u.department_id IS NOT NULL
          AND u.department_id::text <> ''
          AND sd.department IS NOT NULL
          AND sd.department <> ''
          AND u.department_id::text <> sd.department::text`
    );
    for (const row of r.rows) {
      issues.push({
        ...base,
        issueId: "I-04-department-identifier-mismatch",
        rule: "users.department_id and student_details.department must agree (D-022)",
        severity: "medium",
        entity: "users+student_details",
        affected: {
          userId: row.user_id,
          usersDepartmentId: row.user_dept,
          detailsDepartment: row.details_dept,
        },
        expected: "both columns resolve to the same department (canonical departments.id)",
        actual: "literal mismatch (code vs UUID or two different ids)",
        evidence:
          "Roster paths read BOTH columns; a mismatch splits membership between the two retrieval paths (D-002 root cause).",
        affectedModules: ["rosters", "HOD visibility", "faculty scope guard"],
        recommendedCorrection:
          "Normalize the non-canonical side to departments.id. Approval-gated legacy reconciliation — never automatic (mixed identifiers in live data).",
        fixable: false,
        approvalRequired: "principal",
      });
    }
  }

  // ── I-05 (high) duplicate active enrollment ───────────────────────────────
  {
    const r = await query<{ user_id: string; class_ids: string }>(
      `SELECT sd.user_id::text AS user_id,
              string_agg(DISTINCT c.id::text, ', ') AS class_ids
         FROM public.student_details sd
         JOIN public.classes c ON c.id = sd.class_id
        WHERE COALESCE(sd.lifecycle_status,'CURRENT') NOT IN ('DELETED','GRADUATED','ALUMNI')
        GROUP BY sd.user_id
       HAVING COUNT(DISTINCT sd.class_id) > 1`
    );
    for (const row of r.rows) {
      issues.push({
        ...base,
        issueId: "I-05-duplicate-active-enrollment",
        rule: "one student may have at most one ACTIVE current enrollment",
        severity: "high",
        entity: "student_details",
        affected: { userId: row.user_id, classIds: row.class_ids },
        expected: "single class_id (or historical rows with distinct periods)",
        actual: "multiple live classes referenced simultaneously",
        evidence: "Active membership is ambiguous: every roster path may surface the student in several classes.",
        affectedModules: ["rosters", "attendance", "class lists"],
        recommendedCorrection:
          "Keep the true current class; move the others to historical/terminated state. Approval-gated (reassignment).",
        fixable: false,
        approvalRequired: "principal",
      });
    }
  }

  // ── I-06 (medium) class_rosters drift vs canonical enrollment ────────────
  // class_rosters is legacy/import-driven: rows whose student no longer has
  // the canonical link (student_details.class_id / dept+year+section match)
  // are drift. We flag, never delete.
  {
    const r = await query<{ roster_id: string; student: string; section: string | null }>(
      `SELECT cr.id::text AS roster_id,
              cr.student_id::text AS student,
              cs.section_name AS section
         FROM public.class_rosters cr
         LEFT JOIN public.class_sections cs ON cs.section_id = cr.section_id
        WHERE cr.removed_at IS NULL
          AND NOT EXISTS (
                SELECT 1
                  FROM public.student_details sd
                 WHERE sd.user_id = cr.student_id
                   AND COALESCE(sd.lifecycle_status,'CURRENT') NOT IN ('DELETED','GRADUATED','ALUMNI')
                   AND (
                        sd.class_id IS NOT NULL
                     OR EXISTS (SELECT 1 FROM public.classes c
                                  WHERE c.department_id::text = sd.department::text
                                    AND c.year = sd.year
                                    AND (c.section IS NULL OR c.section = '' OR c.section = sd.section))
                   )
              )`
    );
    for (const row of r.rows) {
      issues.push({
        ...base,
        issueId: "I-06-class-roster-drift",
        rule: "class_rosters rows should have a matching canonical enrollment (D-005)",
        severity: "medium",
        entity: "class_rosters",
        affected: { rosterId: row.roster_id, studentId: row.student, section: row.section },
        expected: "student_details row links this student to the same class/section",
        actual: "no canonical enrollment evidence for this roster row",
        evidence:
          "Legacy membership with no academic-enrollment backing: import-driven or stale. Read paths that use class_rosters disagree with roster paths that do not.",
        affectedModules: ["mentor auto-assign", "student-scope checks", "imports"],
        recommendedCorrection:
          "Reconcile with the import batch of record; mark removed_at for stale rows or backfill the canonical link. Approval-gated.",
        fixable: false,
        approvalRequired: "admin",
      });
    }
  }

  // ── I-07 (high) faculty assignment outside class department scope ───────
  {
    const r = await query<{
      assignment_id: string;
      faculty: string;
      faculty_dept: string | null;
      class_dept: string | null;
    }>(
      `SELECT fa.id::text AS assignment_id,
              fa.faculty_id::text AS faculty,
              u.department_id::text AS faculty_dept,
              c.department_id::text AS class_dept
         FROM public.faculty_assignments fa
         JOIN public.users u ON u.id = fa.faculty_id
         JOIN public.classes c ON c.id = fa.class_id
        WHERE fa.is_active
          AND u.department_id IS NOT NULL AND u.department_id::text <> ''
          AND c.department_id IS NOT NULL AND c.department_id::text <> ''
          AND u.department_id::text <> c.department_id::text`
    );
    for (const row of r.rows) {
      issues.push({
        ...base,
        issueId: "I-07-cross-department-faculty-assignment",
        rule: "active faculty assignments must respect department scope (D-008)",
        severity: "high",
        entity: "faculty_assignments",
        affected: {
          assignmentId: row.assignment_id,
          facultyId: row.faculty,
          facultyDepartment: row.faculty_dept,
          classDepartment: row.class_dept,
        },
        expected: "faculty department = class department (or explicit cross-dept approval)",
        actual: "active assignment spans two departments",
        evidence:
          "Faculty visibility and HOD scope assume department-scoped teaching; this row breaks that assumption in rosters and attendance scoping.",
        affectedModules: ["faculty scope guard", "HOD visibility", "attendance scoping"],
        recommendedCorrection:
          "Reassign to a same-department class, correct the faculty's department, or record the cross-dept exception. Approval-gated.",
        fixable: false,
        approvalRequired: "principal",
      });
    }
  }

  // ── I-08 (medium) stale outbox events (failed/stuck propagation) ────────
  {
    const r = await query<{ event: string; created: string; attempts: number }>(
      `SELECT idempotency_key::text AS event,
              created_at::text AS created,
              COALESCE(attempts, 0) AS attempts
         FROM public.domain_outbox
        WHERE processed_at IS NULL
          AND created_at < NOW() - INTERVAL '24 hours'`
    );
    for (const row of r.rows) {
      issues.push({
        ...base,
        issueId: "I-08-stale-outbox-event",
        rule: "unprocessed outbox events must not age past 24h unattended",
        severity: "medium",
        entity: "domain_outbox",
        affected: { event: row.event, createdAt: row.created, attempts: row.attempts },
        expected: "processed_at set by the relay",
        actual: `unprocessed, attempts=${row.attempts}`,
        evidence:
          "Downstream consumers (cache invalidation, audit fan-out) have not observed this domain write; state may be stale.",
        affectedModules: ["outbox relay", "dependent caches", "audit consumers"],
        recommendedCorrection:
          "Re-run relay backoff (bounded retries) or replay the event; verify the consumer is idempotent before replay.",
        fixable: false,
        approvalRequired: "admin",
      });
    }
  }

  // ── I-09 (low) hostel allocation referencing missing room/student ───────
  {
    const r = await query<{ allotment: string; student: string; room: string | null }>(
      `SELECT hra.id::text AS allotment,
              hra.student_id::text AS student,
              hra.room_number AS room
         FROM public.hostel_room_allotments hra
        WHERE hra.vacated_at IS NULL
          AND NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = hra.student_id AND u.role = 'student' AND u.deleted_at IS NULL)`
    );
    for (const row of r.rows) {
      issues.push({
        ...base,
        issueId: "I-09-hostel-allocation-orphan",
        rule: "active hostel allocations must reference a live room and student",
        severity: "low",
        entity: "hostel_room_allotments",
        affected: { allotmentId: row.allotment, studentId: row.student, roomId: row.room },
        expected: "room_id → live hostel_rooms, student_id → live student user",
        actual: "dangling room or student reference",
        evidence:
          "Optional hostel data must never hide the academic record, but a dangling ACTIVE allocation is a stale relationship that misreports occupancy.",
        affectedModules: ["hostel occupancy", "principal people register hostel panel"],
        recommendedCorrection:
          "Release/terminate the stale allocation (room re-provisioned or student departed). Approval-gated.",
        fixable: false,
        approvalRequired: "admin",
      });
    }
  }

  // ── I-10 (medium) active person with no resolvable department / workplace ──
  {
    const r = await query<{ user_id: string; name: string | null; role: string }>(
      `SELECT u.id::text AS user_id, u.name, u.role
         FROM public.users u
        WHERE u.deleted_at IS NULL
          AND u.status = 'ACTIVE'
          AND u.role IN ('student', 'faculty')
          AND (u.department_id IS NULL OR u.department_id = '')
          AND NOT EXISTS (
               SELECT 1 FROM public.student_details sd
                WHERE sd.user_id = u.id
                  AND BTRIM(COALESCE(sd.department, '')) <> ''
          )`
    );
    for (const row of r.rows) {
      issues.push({
        ...base,
        issueId: "I-10-missing-department-workplace",
        rule: "every active student/faculty must resolve to a department (workplace)",
        severity: "medium",
        entity: "user/persons",
        affected: { userId: row.user_id, name: row.name, role: row.role },
        expected: "student_details.department (student) or users.department_id (faculty) is set",
        actual: "no department — workplace, class/subject assignment and attendance attribution all unresolved",
        evidence:
          "A person without a department is floating: no HOD scope, no class/subject assignment scope, attendance cannot be attributed. Inserted persons surface here until their department is set.",
        affectedModules: ["faculty assignments", "class rosters", "attendance attribution", "workplace"],
        recommendedCorrection:
          "Set the department from the import/admission source of record (student_details.department or users.department_id). Approval-gated: never auto-assign.",
        fixable: false,
        approvalRequired: "admin",
      });
    }
  }

  // ── I-11 (high) active faculty with no subject AND no class assignment ───
  // "Floating faculty": neither subject wirings nor active class assignments.
  // (Subject-only-missing is I-12; cross-department is I-13.)
  {
    const r = await query<{ faculty_id: string; name: string | null }>(
      `SELECT u.id::text AS faculty_id, u.name
         FROM public.users u
        WHERE u.role = 'faculty'
          AND u.status = 'ACTIVE'
          AND u.deleted_at IS NULL
          AND NOT EXISTS (
               SELECT 1 FROM public.subject_faculty_wirings sfw
                WHERE sfw.faculty_id = u.id AND sfw.is_active
          )
          AND NOT EXISTS (
               SELECT 1 FROM public.faculty_assignments fa
                WHERE fa.faculty_id = u.id AND fa.is_active
          )`
    );
    for (const row of r.rows) {
      issues.push({
        ...base,
        issueId: "I-11-faculty-unassigned",
        rule: "every active faculty must have a subject wiring or an active class assignment",
        severity: "high",
        entity: "user/faculty",
        affected: { facultyId: row.faculty_id, name: row.name },
        expected: "active subject_faculty_wirings row OR active faculty_assignments row",
        actual: "no subject assignment and no class assignment",
        evidence:
          "Floating faculty cannot be resolved for attendance, timetables or class rosters; a config issue per the attendance-integrity contract (owner: HOD/Admin).",
        affectedModules: ["attendance", "timetables", "class rosters", "faculty dashboard"],
        recommendedCorrection:
          "Assign the faculty a subject (subject_faculty_wirings) and/or class (faculty_assignments) from the import source of record. Approval-gated.",
        fixable: false,
        approvalRequired: "admin",
      });
    }
  }

  // ── I-12 (medium) faculty has subjects but no active class assignment ────
  {
    const r = await query<{ faculty_id: string; name: string | null }>(
      `SELECT u.id::text AS faculty_id, u.name
         FROM public.users u
        WHERE u.role = 'faculty'
          AND u.status = 'ACTIVE'
          AND u.deleted_at IS NULL
          AND EXISTS (
               SELECT 1 FROM public.subject_faculty_wirings sfw
                WHERE sfw.faculty_id = u.id AND sfw.is_active
          )
          AND NOT EXISTS (
               SELECT 1 FROM public.faculty_assignments fa
                WHERE fa.faculty_id = u.id AND fa.is_active
          )`
    );
    for (const row of r.rows) {
      issues.push({
        ...base,
        issueId: "I-12-faculty-subject-no-class",
        rule: "faculty with a subject assignment must have at least one active class assignment",
        severity: "medium",
        entity: "user/faculty",
        affected: { facultyId: row.faculty_id, name: row.name },
        expected: "≥1 active faculty_assignments row (class + subject)",
        actual: "subject wired but no class to teach",
        evidence:
          "A subject without a class leaves the timetable and attendance sourceless for that faculty (attendance-integrity contract: HOD/Admin owns the missing link).",
        affectedModules: ["timetables", "attendance", "class rosters"],
        recommendedCorrection:
          "Bind the faculty's subject to a class via faculty_assignments (HOD), then schedule the timetable slot. Approval-gated.",
        fixable: false,
        approvalRequired: "admin",
      });
    }
  }

  // ── I-13 (high) faculty subject assignment outside the faculty's department ─
  {
    const r = await query<{
      assignment: string;
      faculty: string;
      subject: string;
      faculty_dept: string;
      subject_dept: string;
    }>(
      `SELECT fa.id::text AS assignment,
              fa.faculty_id::text AS faculty,
              fa.subject_code,
              u.department_id::text AS faculty_dept,
              s.department_id::text AS subject_dept
         FROM public.faculty_assignments fa
         JOIN public.users u ON u.id = fa.faculty_id AND u.deleted_at IS NULL
         JOIN public.subjects s ON s.code = fa.subject_code AND s.is_active
        WHERE fa.is_active
          AND fa.subject_code IS NOT NULL
          AND u.department_id IS NOT NULL
          AND s.department_id IS NOT NULL
          AND u.department_id <> s.department_id`
    );
    for (const row of r.rows) {
      issues.push({
        ...base,
        issueId: "I-13-faculty-subject-mismatch",
        rule: "active faculty subject assignments must stay within the faculty's department",
        severity: "high",
        entity: "faculty_assignments",
        affected: {
          assignmentId: row.assignment,
          facultyId: row.faculty,
          subject: row.subject,
          facultyDept: row.faculty_dept,
          subjectDept: row.subject_dept,
        },
        expected: `subject ${row.subject} owned by department ${row.subject_dept} matches faculty department ${row.faculty_dept}`,
        actual: "cross-department subject assignment",
        evidence:
          "Cross-department subject wiring breaks attendance attribution and timetable ownership for both departments.",
        affectedModules: ["attendance", "timetables", "department dashboards"],
        recommendedCorrection:
          "Confirm the correct department mapping (or correct the subject's ownership) with the HODs of both departments. Approval-gated.",
        fixable: false,
        approvalRequired: "admin",
      });
    }
  }

  // ── I-14 (high) duplicate active timetable slots ─────────────────────────
  {
    const r = await query<{ slot: string; section: string; day: string; period: string }>(
      `SELECT ts1.id::text AS slot, ts1.section_id::text AS section,
              ts1.day_of_week::text AS day, ts1.period_no::text AS period
         FROM public.timetable_slots ts1
        WHERE ts1.is_active
          AND EXISTS (
               SELECT 1 FROM public.timetable_slots ts2
                WHERE ts2.is_active
                  AND ts2.section_id = ts1.section_id
                  AND ts2.day_of_week = ts1.day_of_week
                  AND ts2.period_no = ts1.period_no
                  AND ts2.id > ts1.id
          )`
    );
    for (const row of r.rows) {
      issues.push({
        ...base,
        issueId: "I-14-duplicate-active-slot",
        rule: "one section may have at most one active slot per (day, period)",
        severity: "high",
        entity: "timetable_slots",
        affected: { slotId: row.slot, sectionId: row.section, day: row.day, period: row.period },
        expected: "a single active slot for section/day/period",
        actual: "multiple active slots compete for the same period",
        evidence:
          "Duplicate active slots make the attendance period ambiguous: the session source is no longer unique (attendance-integrity contract).",
        affectedModules: ["timetables", "attendance"],
        recommendedCorrection:
          "Deactivate the stale duplicate slot (keep the authoritative one) via the HOD timetable workbench. Approval-gated.",
        fixable: false,
        approvalRequired: "admin",
      });
    }
  }

  // ── I-15 (medium) attendance records without a timetable source ──────────
  {
    const r = await query<{ record: string; class_id: string; period: string; day: string }>(
      `SELECT ar.id::text AS record,
              ar.class_id::text AS class_id,
              ar.period_no::text AS period,
              extract(isodow FROM ar.date)::int::text AS day
         FROM public.attendance_records ar
        WHERE ar.class_id IS NOT NULL
          AND ar.period_no IS NOT NULL
          AND NOT EXISTS (
               SELECT 1 FROM public.class_periods cp
                WHERE cp.class_id = ar.class_id
                  AND cp.period_no = ar.period_no
                  AND cp.day_of_week = extract(isodow FROM ar.date)::int
          )`
    );
    for (const row of r.rows) {
      issues.push({
        ...base,
        issueId: "I-15-attendance-session-no-timetable-source",
        rule: "an attendance record with a period must resolve to a class_periods timetable entry",
        severity: "medium",
        entity: "attendance_records",
        affected: { recordId: row.record, classId: row.class_id, period: row.period, day: row.day },
        expected: "class_periods row for (class, period_no, day_of_week)",
        actual: "no timetable source for the recorded period",
        evidence:
          "The session cannot be validated against an authoritative timetable entry; attendance integrity requires the period to resolve to a scheduled slot.",
        affectedModules: ["attendance", "timetables", "class_periods"],
        recommendedCorrection:
          "Schedule the missing class_periods entry (HOD) or correct the recorded period/class. Approval-gated.",
        fixable: false,
        approvalRequired: "admin",
      });
    }
  }

  const order = { critical: 0, high: 1, medium: 2, low: 3 } as const;
  issues.sort((a, b) => order[a.severity] - order[b.severity] || a.issueId.localeCompare(b.issueId));
  return issues;
}
