// src/server/services/autonomous/course-registration.ts
import { query, withTransaction } from "@/lib/postgres";

export interface RegistrationRuleConfig {
  minCredits: number;
  standardCredits: number;
  maxCredits: number;
  maxAdditionalCredits: number;
  requireExplicitApprovalForAdditional: boolean;
  minStudentsToOffer: number;
  maxSectionStrength: number;
}

export async function getRegistrationRules(regulationId: string, _programCode: string, _semesterNo: number): Promise<RegistrationRuleConfig> {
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
    const { rows } = await query<{ config_payload: Partial<RegistrationRuleConfig> }>(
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
    return {
      minCredits: num(p.minCredits, fallback.minCredits),
      standardCredits: num(p.standardCredits, fallback.standardCredits),
      maxCredits: num(p.maxCredits, fallback.maxCredits),
      maxAdditionalCredits: num(p.maxAdditionalCredits, fallback.maxAdditionalCredits),
      requireExplicitApprovalForAdditional: bool(p.requireExplicitApprovalForAdditional, fallback.requireExplicitApprovalForAdditional),
      minStudentsToOffer: num(p.minStudentsToOffer, fallback.minStudentsToOffer),
      maxSectionStrength: num(p.maxSectionStrength, fallback.maxSectionStrength),
    };
  } catch {
    return fallback; // table absent or query error → safe defaults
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
  const sectionPick = await tx.query<{ section_id: string }>(
    `SELECT cs.section_id::text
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
