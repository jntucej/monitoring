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

export async function getRegistrationRules(_regulationId: string, _programCode: string, _semesterNo: number): Promise<RegistrationRuleConfig> {
  return {
    minCredits: 16,
    standardCredits: 22,
    maxCredits: 26,
    maxAdditionalCredits: 4,
    requireExplicitApprovalForAdditional: true,
    minStudentsToOffer: 15,
    maxSectionStrength: 75,
  };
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
