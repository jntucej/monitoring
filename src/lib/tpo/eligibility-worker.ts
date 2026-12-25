// src/lib/tpo/eligibility-worker.ts
// Background eligibility evaluation using job_runs + bounded concurrency.
// Deterministic: LLM never decides eligibility.
import { query } from "@/lib/postgres";
import { evaluateStudent, type EligibilityRuleSet, type StudentAcademic } from "./eligibility";

export async function runEligibilityForDrive(driveId: string, ruleSetId: string, version: number): Promise<{ evaluated: number; counts: Record<string, number> }> {
  const jobId = `tpo_eligibility_${driveId}_${version}`;
  await query(`INSERT INTO public.job_runs (job_id, status) VALUES ($1,'running') ON CONFLICT (job_id) DO UPDATE SET status='running', start_time=NOW()`, [jobId]);

  const drive = await query<{
    eligible_batches: number[]; eligible_departments: string[]; eligible_branches: string[];
    min_cgpa: number | null; active_backlogs_allowed: boolean; historical_backlogs_allowed: boolean; education_gap_allowed: boolean;
  }>(`SELECT eligible_batches, eligible_departments, eligible_branches, min_cgpa, active_backlogs_allowed, historical_backlogs_allowed, education_gap_allowed FROM public.tpo_placement_drives WHERE id=$1`, [driveId]);

  const rules: EligibilityRuleSet = {
    eligible_batches: drive.rows[0]?.eligible_batches ?? [],
    eligible_departments: drive.rows[0]?.eligible_departments ?? [],
    eligible_branches: drive.rows[0]?.eligible_branches ?? [],
    min_cgpa: drive.rows[0]?.min_cgpa ?? null,
    active_backlogs_allowed: drive.rows[0]?.active_backlogs_allowed ?? false,
    historical_backlogs_allowed: drive.rows[0]?.historical_backlogs_allowed ?? true,
    education_gap_allowed: drive.rows[0]?.education_gap_allowed ?? true,
  };

  const students = await query<StudentAcademic>(
    `SELECT u.id AS user_id, u.name, u.role, sd.roll, sd.department, sd.branch, sd.graduation_year, sd.cgpa,
            sd.active_backlogs, sd.cleared_backlogs, sd.lifecycle_status, sd.academic_status
       FROM public.users u JOIN public.student_details sd ON sd.user_id = u.id
      WHERE u.role='student' AND (sd.lifecycle_status IN ('CURRENT','GRADUATED','ALUMNI') OR sd.lifecycle_status IS NULL)`
  );

  const results = students.rows.map((s) => ({ ...s, ...evaluateStudent(s, rules) }));

  for (const s of results) {
    await query(
      `INSERT INTO public.tpo_eligibility_evaluations (drive_id, rule_set_id, student_id, status, rule_results, failure_reasons, evaluated_at)
       VALUES ($1,$2,$3,$4,$5,$6,NOW())
       ON CONFLICT (drive_id, rule_set_id, student_id) DO UPDATE
         SET status=EXCLUDED.status, rule_results=EXCLUDED.rule_results, failure_reasons=EXCLUDED.failure_reasons, evaluated_at=NOW()`,
      [driveId, ruleSetId, s.user_id, s.status, JSON.stringify(s.rule_results), s.failure_reasons]
    );
  }

  const counts = results.reduce((acc, s) => { acc[s.status] = (acc[s.status] ?? 0) + 1; return acc; }, {} as Record<string, number>);
  await query(`UPDATE public.job_runs SET status='success', end_time=NOW(), records_affected=$1 WHERE job_id=$2`, [results.length, jobId]);
  return { evaluated: results.length, counts };
}
