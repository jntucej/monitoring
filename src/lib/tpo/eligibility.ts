// src/lib/tpo/eligibility.ts
// Deterministic, explainable eligibility engine. LLM never decides.
export interface EligibilityRuleSet {
  eligible_batches: number[];
  eligible_departments: string[];
  eligible_branches: string[];
  min_cgpa: number | null;
  active_backlogs_allowed: boolean;
  historical_backlogs_allowed: boolean;
  education_gap_allowed: boolean;
}
export interface StudentAcademic {
  user_id: string;
  roll: string;
  name: string;
  department: string | null;
  branch: string | null;
  graduation_year: number | null;
  cgpa: number | null;
  active_backlogs: number;
  cleared_backlogs: number;
  lifecycle_status: string;
  academic_status: string | null;
}
export type EligibilityStatus = "ELIGIBLE" | "NOT_ELIGIBLE" | "REVIEW_REQUIRED" | "DATA_UNAVAILABLE";

export function evaluateStudent(student: StudentAcademic, rules: EligibilityRuleSet): { status: EligibilityStatus; rule_results: Record<string, boolean | null>; failure_reasons: string[] } {
  const rule_results: Record<string, boolean | null> = {};
  const failures: string[] = [];
  // DATA_UNAVAILABLE: missing critical academic data
  if (student.graduation_year == null || student.cgpa == null) {
    return { status: "DATA_UNAVAILABLE", rule_results: { data_present: false }, failure_reasons: ["Missing graduation_year or cgpa"] };
  }
  // batch
  const batchOk = rules.eligible_batches.length === 0 || rules.eligible_batches.includes(student.graduation_year);
  rule_results.batch = batchOk;
  if (!batchOk) failures.push(`graduation_year ${student.graduation_year} not in ${rules.eligible_batches.join(",")}`);
  // department
  const deptOk = rules.eligible_departments.length === 0 || rules.eligible_departments.includes(student.department ?? "");
  rule_results.department = deptOk;
  if (!deptOk) failures.push(`department ${student.department} not eligible`);
  // branch
  const branchOk = rules.eligible_branches.length === 0 || rules.eligible_branches.includes(student.branch ?? "");
  rule_results.branch = branchOk;
  if (!branchOk) failures.push(`branch ${student.branch} not eligible`);
  // cgpa
  let cgpaOk = true;
  if (rules.min_cgpa != null) {
    cgpaOk = student.cgpa >= rules.min_cgpa;
    if (!cgpaOk) failures.push(`cgpa ${student.cgpa} < ${rules.min_cgpa}`);
  }
  rule_results.cgpa = cgpaOk;
  // active backlogs
  let activeOk = true;
  if (!rules.active_backlogs_allowed && student.active_backlogs > 0) {
    activeOk = false;
    failures.push(`active backlogs ${student.active_backlogs} not allowed`);
  }
  rule_results.active_backlogs = activeOk;
  // historical backlogs (cleared)
  let histOk = true;
  if (!rules.historical_backlogs_allowed && student.cleared_backlogs > 0) {
    histOk = false;
    failures.push(`historical backlogs ${student.cleared_backlogs} not allowed`);
  }
  rule_results.historical_backlogs = histOk;
  // unknown academic status -> review
  if (student.academic_status && !["ACTIVE", "NORMAL", null].includes(student.academic_status)) {
    return { status: "REVIEW_REQUIRED", rule_results, failure_reasons: [`academic_status ${student.academic_status} requires review`] };
  }
  const eligible = batchOk && deptOk && branchOk && cgpaOk && activeOk && histOk;
  return { status: eligible ? "ELIGIBLE" : "NOT_ELIGIBLE", rule_results, failure_reasons: failures };
}
