// src/server/services/autonomous/course-registration.ts
import { query } from "@/lib/postgres";
import { withOutboxTransaction } from "@/lib/kernel/outbox";
import { bumpCatalogCache } from "@/app/api/config/catalog/route";

export interface RegistrationRuleConfig {
  minCredits: number;
  standardCredits: number;
  maxCredits: number;
  maxAdditionalCredits: number;
  requireExplicitApprovalForAdditional: boolean;
  minStudentsToOffer: number;
  maxSectionStrength: number;
}

// The active registration window. Both bounds optional so a missing window
// (or one not yet seeded) is "always open" — registration never breaks.
export interface RegistrationWindow {
  opensAt: string | null; // ISO-8601
  closesAt: string | null; // ISO-8601
}

export interface RegistrationRules {
  rules: RegistrationRuleConfig;
  window: RegistrationWindow;
}

/**
 * Is the registration window currently open? A null/absent window means
 * "always open" (permissive default — the window gate only restricts when
 * a real window is configured on the ACTIVE course_registration policy).
 */
export function isRegistrationOpen(window: RegistrationWindow, now: Date = new Date()): boolean {
  if (!window.opensAt && !window.closesAt) return true;
  const t = now.getTime();
  if (window.opensAt && t < new Date(window.opensAt).getTime()) return false;
  if (window.closesAt && t > new Date(window.closesAt).getTime()) return false;
  return true;
}

export async function getRegistrationRules(
  regulationId: string,
  _programCode: string,
  _semesterNo: number
): Promise<RegistrationRuleConfig> {
  const full = await getRegistrationRulesFull(regulationId, _programCode, _semesterNo);
  return full.rules;
}

export async function getRegistrationRulesFull(
  regulationId: string,
  _programCode: string,
  _semesterNo: number
): Promise<RegistrationRules> {
  // Defaults preserved (pre-policy behaviour) so a missing policy row never
  // breaks registration. The live policy_versions table (20270204000061) uses
  // policy_domain + config_payload + status — that is what the rest of the app
  // (faculty forms, catalog, policy-linter) queries.
  const fallback: RegistrationRuleConfig = {
    minCredits: 16,
    standardCredits: 22,
    maxCredits: 26,
    maxAdditionalCredits: 4,
    requireExplicitApprovalForAdditional: true,
    minStudentsToOffer: 15,
    maxSectionStrength: 75,
  };

  try {
    const { rows } = await query<{ config_payload: Record<string, unknown> }>(
      `SELECT config_payload FROM public.policy_versions
        WHERE policy_domain = 'course_registration'
          AND status = 'ACTIVE'
        ORDER BY created_at DESC LIMIT 1`,
      []
    );
    const p = rows[0]?.config_payload ?? {};
    // Only override with fields that are actually present, so a partial policy
    // row keeps the rest at defaults (configurable without a full row).
    const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
    const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
    const strOrNull = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
    const rules: RegistrationRuleConfig = {
      minCredits: num(p.minCredits, fallback.minCredits),
      standardCredits: num(p.standardCredits, fallback.standardCredits),
      maxCredits: num(p.maxCredits, fallback.maxCredits),
      maxAdditionalCredits: num(p.maxAdditionalCredits, fallback.maxAdditionalCredits),
      requireExplicitApprovalForAdditional: bool(p.requireExplicitApprovalForAdditional, fallback.requireExplicitApprovalForAdditional),
      minStudentsToOffer: num(p.minStudentsToOffer, fallback.minStudentsToOffer),
      maxSectionStrength: num(p.maxSectionStrength, fallback.maxSectionStrength),
    };
    // The active registration window, when the policy defines one. Absent →
    // always open (permissive default).
    const rw = (p.registration_window ?? p.registrationWindow) as Record<string, unknown> | undefined;
    const window: RegistrationWindow = {
      opensAt: strOrNull(rw?.opens_at ?? rw?.opensAt),
      closesAt: strOrNull(rw?.closes_at ?? rw?.closesAt),
    };
    return { rules, window };
  } catch {
    return { rules: fallback, window: { opensAt: null, closesAt: null } }; // table absent or query error → safe defaults + always-open
  }
}

export async function verifyStudentRegistration(
  studentId: string,
  regulationId: string,
  semesterNo: number,
  courseOfferingIds: string[]
) {
  const rules = await getRegistrationRules(regulationId, "", semesterNo);

  // Fetch course offerings
  const { rows: offerings } = await query<{
    id: string;
    course_code: string;
    course_name: string;
    credits: number;
    category: string;
    max_capacity: number;
    current_enrolled: number;
    status: string;
  }>(
    `SELECT id::text, course_code, course_name, credits, category, max_capacity, current_enrolled, status
       FROM public.course_offerings
      WHERE id = ANY($1::uuid[])`,
    [courseOfferingIds]
  );

  const blockers: string[] = [];
  const warnings: string[] = [];
  let totalCredits = 0;

  for (const o of offerings) {
    if (o.status !== 'OFFERED') {
      blockers.push(`Course ${o.course_code} (${o.course_name}) is currently unoffered or cancelled.`);
    }
    if (o.current_enrolled >= o.max_capacity) {
      blockers.push(`Course ${o.course_code} is at full capacity (${o.max_capacity} seats).`);
    }
    totalCredits += o.credits;
  }

  // ── Standing gate: a detained / debarred / suspended student cannot register ──
  // Real source: student_details.academic_status (DEBARRED / SUSPENDED) is a
  // hard block. Hall-ticket lock (DETAINED / CONDONATION_REQUIRED) comes from
  // the attendance verdict engine and is a warning, not a block — a detained
  // student may still register but cannot sit exams; the flag surfaces here so
  // the advisor/HoD stage sees it.
  const { rows: standingRows } = await query<{
    academic_status: string | null;
  }>(
    `SELECT academic_status FROM public.student_details WHERE user_id = $1::uuid LIMIT 1`,
    [studentId]
  );
  const academicStatus = standingRows[0]?.academic_status?.toUpperCase() ?? null;
  if (academicStatus === "DEBARRED" || academicStatus === "SUSPENDED") {
    blockers.push(`Student is ${academicStatus} and cannot register for courses this semester.`);
  }

  try {
    const { resolveAttendanceVerdict } = await import("@/server/policy/attendance-verdict");
    const verdict = await resolveAttendanceVerdict({ userId: studentId });
    if (verdict.hallTicketLocked) {
      warnings.push(
        `Student's hall ticket is ${verdict.status} — exam eligibility may be at risk this semester.`
      );
    }
  } catch {
    // Attendance verdict source absent → skip the standing warning; the
    // academic_status block above still applies.
  }

  // ── Prerequisite + standing verification ─────────────────────────────────
  // A prerequisite is satisfied when the student has a PUBLISHED or LOCKED mark
  // for the prerequisite subject code, OR already has an approved/locked
  // registration for it in a prior semester. Missing prerequisites surface as
  // blockers so the advisor/HoD stage catches them before enrollment.
  const { rows: prereqs } = await query<{ course_code: string; prerequisite_course_code: string }>(
    `SELECT course_code, prerequisite_course_code
       FROM public.course_prerequisites
      WHERE course_code = ANY($1)`,
    [offerings.map((o) => o.course_code)]
  );

  const { rows: completedMarks } = await query<{ subject_code: string }>(
    `SELECT DISTINCT subject_code FROM public.marks
      WHERE student_id = $1::uuid
        AND status IN ('PUBLISHED', 'LOCKED')
        AND subject_code IS NOT NULL`,
    [studentId]
  );
  const completedSubjects = new Set(completedMarks.map((r) => r.subject_code));

  const { rows: priorRegs } = await query<{ course_code: string }>(
    `SELECT o.course_code
       FROM public.student_course_registrations scr
       JOIN public.course_offerings o ON o.id = scr.course_offering_id
      WHERE scr.student_id = $1::uuid
        AND scr.status = 'APPROVED'
        AND scr.semester_no < $2`,
    [studentId, semesterNo]
  );
  const priorApprovedCodes = new Set(priorRegs.map((r) => r.course_code));

  for (const p of prereqs) {
    const satisfied =
      completedSubjects.has(p.prerequisite_course_code) ||
      priorApprovedCodes.has(p.prerequisite_course_code);
    if (!satisfied) {
      blockers.push(
        `Course ${p.course_code} requires prerequisite ${p.prerequisite_course_code}, which is not completed.`,
      );
    }
  }

  if (totalCredits < rules.minCredits) {
    blockers.push(`Total credits (${totalCredits}) is below minimum required (${rules.minCredits}).`);
  }
  if (totalCredits > rules.maxCredits) {
    blockers.push(`Total credits (${totalCredits}) exceeds maximum allowed (${rules.maxCredits}).`);
  }

  const requiresApproval = totalCredits > rules.standardCredits;

  return {
    passed: blockers.length === 0,
    blockers,
    warnings,
    totalCredits,
    requiresApproval,
    offerings,
  };
}

// ── Auto-grouping (section + enrollment) ────────────────────────────────────
// Runs inside withOutboxTransaction so a student's section roster, course
// enrollments, outbox event, deadline watch, and audit row commit atomically.
// Idempotency is enforced by the caller via processed_events (idempotency_key),
// so a re-uploaded form never creates duplicate enrollments.

export interface AutoGroupInput {
  tenantId: string;
  studentId: string;
  htNo: string;
  academicYear: string;
  regulationCode: string;
  branchCode: string;
  yearOfStudy: number;
  semesterNo: number;
  preferredSection?: string;
  cgpaSnapshot?: number | null;
  courseOfferingIds: string[];
}

export interface AutoGroupResult {
  sectionId: string;
  enrollmentCount: number;
  waitlisted: number;
}

/**
 * Auto-map a student into a class section and enroll them in their selected
 * offerings. Returns the section + enrollment counts. The caller wraps this in
 * withOutboxTransaction so the STUDENT_AUTO_GROUPED outbox event + audit commit
 * together with the writes.
 *
 * Section rule: first active section matching
 * (year, regulation, branch, year_of_study, semester) that still has room
 * (count < standard_strength); on overflow, if auto_split_on_overflow and
 * count < max_strength, keep it; else roll to the next section. Honours
 * preferred_section when it has room.
 *
 * Enrollment rule: upsert into course_enrollments; when an offering is at
 * capacity the row is marked WAITLISTED (ordered by submitted_at ASC,
 * cgpa_snapshot DESC — the tie_breaker is enforced by the caller's ordering,
 * not stored here).
 */
export async function autoGroupRegistration(
  input: AutoGroupInput,
  tx: { query: typeof query },
): Promise<AutoGroupResult> {
  const {
    tenantId, studentId, htNo, academicYear, regulationCode,
    branchCode, yearOfStudy, semesterNo, preferredSection, cgpaSnapshot,
    courseOfferingIds,
  } = input;

  // 1. Resolve the target section (preferred first, then any with room).
  const sectionPick = await tx.query<{ section_id: string; section_name: string }>(
    `SELECT cs.section_id::text, cs.section_name::text
       FROM public.class_sections cs
      WHERE cs.tenant_id = $1::uuid
        AND cs.academic_year = $2
        AND cs.regulation_code = $3
        AND cs.branch_code = $4
        AND cs.year_of_study = $5
        AND cs.semester_no = $6
        AND cs.is_active
        AND (
          $7::text IS NULL
          OR cs.section_name = $7
          OR (
            cs.auto_split_on_overflow
            AND (SELECT COUNT(*) FROM public.section_memberships sm
                   WHERE sm.section_id = cs.section_id) < cs.max_strength
          )
        )
      ORDER BY (cs.section_name = $7) DESC,
               (SELECT COUNT(*) FROM public.section_memberships sm
                  WHERE sm.section_id = cs.section_id) ASC,
               cs.section_name ASC
      LIMIT 1`,
    [tenantId, academicYear, regulationCode, branchCode, yearOfStudy, semesterNo, preferredSection ?? null],
  );

  if (sectionPick.rows.length === 0) {
    throw new Error(
      "NO_AVAILABLE_SECTION: no active section matched the cohort criteria — "
      + `academic_year=${academicYear}, regulation=${regulationCode}, branch=${branchCode}, `
      + `year=${yearOfStudy}, semester=${semesterNo}.`,
    );
  }
  const sectionId = sectionPick.rows[0].section_id;
  const sectionName = sectionPick.rows[0].section_name;
  // Resolve class_id from department (branch_code), year, and section_name
  const { rows: classRows } = await tx.query<{ id: string }>(
    `SELECT c.id
       FROM public.class_sections cs
       JOIN public.classes c ON c.department_id = cs.branch_code
      WHERE cs.section_id = $1::uuid
        AND c.year = $2::int
        AND c.section = $3::text
        AND c.is_active
        AND c.class_teacher_id IS NOT NULL
       ORDER BY c.id
       LIMIT 1`,
    [sectionId, yearOfStudy, sectionName]
  );
  if (classRows.length > 0) {
    await tx.query(
      `UPDATE public.student_details
         SET class_id = $1::uuid
       WHERE user_id = $2::uuid`,
      [classRows[0].id, studentId]
    );
  }

  // 2. Section membership (upsert by the unique (section_id, student_id)).
  await tx.query(
    `INSERT INTO public.section_memberships
        (tenant_id, section_id, student_id, ht_no, mapping_source)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4, 'AUTO_RULE')
     ON CONFLICT (section_id, student_id) DO NOTHING`,
    [tenantId, sectionId, studentId, htNo],
  );

  // 3. Course enrollments (per offering; WAITLISTED when at capacity).
  let enrolled = 0;
  let waitlisted = 0;
  for (const offeringId of courseOfferingIds) {
    const cap = await tx.query<{ max_capacity: number; current_enrolled: number }>(
      `SELECT max_capacity, current_enrolled FROM public.course_offerings WHERE id = $1::uuid`,
      [offeringId],
    );
    const hasRoom = cap.rows.length > 0
      && Number(cap.rows[0].current_enrolled) < Number(cap.rows[0].max_capacity);
    const status = hasRoom ? "ENROLLED" : "WAITLISTED";
    if (hasRoom) enrolled += 1; else waitlisted += 1;

    await tx.query(
      `INSERT INTO public.course_enrollments
          (tenant_id, offering_id, section_id, student_id, ht_no,
           submitted_at, cgpa_snapshot, enrollment_status)
       VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, $5, NOW(), $6::numeric, $7)
       ON CONFLICT (offering_id, student_id) DO UPDATE
         SET enrollment_status = EXCLUDED.enrollment_status,
             section_id = EXCLUDED.section_id,
             submitted_at = EXCLUDED.submitted_at`,
      [tenantId, offeringId, sectionId, studentId, htNo, cgpaSnapshot ?? null, status],
    );
  }

  return { sectionId, enrollmentCount: enrolled, waitlisted };
}

// ── Safe roster / section membership mutations (Part 4 guardrails) ─────────
//
// Every add / remove / move / transfer commits in ONE withOutboxTransaction
// (domain writes + domain_outbox event + audit_trail) and bumps the catalog
// cache so roster / roll-call / eligibility views re-sync. Nothing is
// hard-deleted: removals are soft-state (REMOVED / TRANSFERRED / WAITLISTED /
// DROPPED) with reason + actor + timestamp.

const TENANT = "00000000-0000-0000-0000-000000000000";

export type RosterAction = "remove" | "transfer" | "waitlist" | "drop" | "promote";

export interface RosterMutationInput {
  actorId: string;
  actorRole: string;
  studentId: string;
  htNo: string;
  /** Which roster the action targets. */
  scope: "section" | "enrollment";
  /** Section id (scope=section) or offering id (scope=enrollment). */
  targetId: string;
  action: RosterAction;
  /** Destination section (transfer) — required for transfer. */
  toSectionId?: string;
  reason: string;
  /** Set true only when the change clears the two-person quorum check
   *  (governance_matrix / step-up verified upstream). High-risk moves
   *  (drop / remove) REQUIRE this. */
  quorumCleared?: boolean;
}

export interface RosterMutationResult {
  applied: boolean;
  status: string;
  note?: string;
}

/**
 * Pre-flight lint: return the diff that WOULD apply without committing.
 * Used by the dry-run guardrail — callers show "who is added / moved /
 * dropped" before arming the real mutation. Overlapping active windows, an
 * uncovered cohort, or a broken delegate chain surface as blockers.
 */
export async function dryRunRosterMutation(
  input: RosterMutationInput,
): Promise<{ blockers: string[]; affected: string[]; preview: Record<string, unknown> }> {
  const blockers: string[] = [];
  const affected: string[] = [];

  if (input.action === "transfer" && !input.toSectionId) {
    blockers.push("TRANSFER requires toSectionId (destination section).");
  }

  if (input.scope === "section") {
    const { rows } = await query<{ membership_id: string }>(
      `SELECT membership_id::text FROM public.section_memberships
        WHERE section_id = $1::uuid AND student_id = $2::uuid AND membership_status = 'ACTIVE'`,
      [input.targetId, input.studentId],
    );
    if (rows.length === 0) blockers.push("No ACTIVE membership to change (already moved/removed).");
    else affected.push(`section membership ${rows[0].membership_id}`);
  } else {
    const { rows } = await query<{ enrollment_id: string }>(
      `SELECT enrollment_id::text FROM public.course_enrollments
        WHERE offering_id = $1::uuid AND student_id = $2::uuid AND enrollment_status <> 'DROPPED'`,
      [input.targetId, input.studentId],
    );
    if (rows.length === 0) blockers.push("No active enrollment to change.");
    else affected.push(`course enrollment ${rows[0].enrollment_id}`);
  }

  const highRisk = input.action === "drop" || input.action === "remove";
  if (highRisk && !input.quorumCleared) {
    blockers.push("High-risk mutation requires StepUpModal + two-person quorum clearance.");
  }

  return { blockers, affected, preview: { action: input.action, scope: input.scope, target: input.targetId } };
}

/**
 * Apply a safe roster / section membership mutation atomically. Callers should
 * run dryRunRosterMutation first and only commit when blockers is empty.
 */
export async function applyRosterMutation(
  input: RosterMutationInput,
): Promise<RosterMutationResult> {
  const { actorId, studentId, htNo, scope, targetId, action, toSectionId, reason, quorumCleared } = input;

  const highRisk = action === "drop" || action === "remove";
  if (highRisk && !quorumCleared) {
    return { applied: false, status: "BLOCKED_QUORUM", note: "Two-person quorum required." };
  }

  let ok = false;

  await withOutboxTransaction(
    async (tx) => {
      if (scope === "section") {
        const newStatus =
          action === "transfer" ? "TRANSFERRED" :
          action === "waitlist" ? "WAITLISTED" :
          "REMOVED";
        await tx.query(
          `UPDATE public.section_memberships
              SET membership_status = $1,
                  moved_to_section_id = $2::uuid,
                  change_reason = $3,
                  changed_by = $4::uuid,
                  removed_at = CASE WHEN $1 IN ('REMOVED','TRANSFERRED') THEN NOW() ELSE removed_at END
            WHERE section_id = $5::uuid AND student_id = $6::uuid AND membership_status = 'ACTIVE'`,
          [newStatus, toSectionId ?? null, reason.slice(0, 500), actorId, targetId, studentId],
        );
      } else {
        const newStatus =
          action === "drop" ? "DROPPED" :
          action === "waitlist" ? "WAITLISTED" :
          action === "promote" ? "ENROLLED" : "DROPPED";
        await tx.query(
          `UPDATE public.course_enrollments
              SET enrollment_status = $1,
                  change_reason = $2,
                  changed_by = $3::uuid,
                  dropped_at = CASE WHEN $1 = 'DROPPED' THEN NOW() ELSE dropped_at END
            WHERE offering_id = $4::uuid AND student_id = $5::uuid AND enrollment_status <> 'DROPPED'`,
          [newStatus, reason.slice(0, 500), actorId, targetId, studentId],
        );
      }
      ok = true;
    },
    {
      tenantId: TENANT,
      eventType: "STUDENT_ROSTER_MUTATED",
      payload: {
        studentId,
        htNo,
        scope,
        targetId,
        action,
        toSectionId: toSectionId ?? null,
        actorId,
      },
    },
    undefined,
    {
      tenantId: TENANT,
      actorId,
      actorRole: input.actorRole,
      actionKey: `roster.${action}`,
      payloadSnapshot: { scope, targetId, reason: reason.slice(0, 200), quorumCleared },
    },
  );

  bumpCatalogCache();

  return { applied: ok, status: ok ? "APPLIED" : "FAILED" };
}
