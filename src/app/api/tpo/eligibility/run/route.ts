// /api/tpo/eligibility/run/route.ts
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { recordMutationAudit } from "@/middleware/entityAuthorization";
import { evaluateStudent, type EligibilityRuleSet } from "@/lib/tpo/eligibility";

async function implPost(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const { auth, body } = ctx as { auth: AuthContext; body: any };
  const b = body || {};
  const driveId = b.drive_id;
  if (!driveId || typeof driveId !== "string") return fail("VALIDATION_ERROR", "drive_id required", 400);

  // Load drive
  const driveRes = await query<{ id: string; eligible_batches: number[]; eligible_departments: string[]; eligible_branches: string[]; min_cgpa: number | null; active_backlogs_allowed: boolean; historical_backlogs_allowed: boolean; education_gap_allowed: boolean; }>(
    `SELECT id, eligible_batches, eligible_departments, eligible_branches, min_cgpa, active_backlogs_allowed, historical_backlogs_allowed, education_gap_allowed FROM public.tpo_placement_drives WHERE id = $1`, [driveId]);
  if (driveRes.rows.length === 0) return fail("NOT_FOUND", "drive not found", 404);
  const d = driveRes.rows[0];

  // Rule set version
  const versionRes = await query<{ version: number }>(`SELECT COALESCE(MAX(version), 0) + 1 AS version FROM public.tpo_eligibility_rule_sets WHERE drive_id = $1`, [driveId]);
  const version = versionRes.rows[0].version;
  const rules: EligibilityRuleSet = {
    eligible_batches: d.eligible_batches ?? [],
    eligible_departments: d.eligible_departments ?? [],
    eligible_branches: d.eligible_branches ?? [],
    min_cgpa: d.min_cgpa ?? null,
    active_backlogs_allowed: d.active_backlogs_allowed ?? false,
    historical_backlogs_allowed: d.historical_backlogs_allowed ?? true,
    education_gap_allowed: d.education_gap_allowed ?? true,
  };
  await query(`INSERT INTO public.tpo_eligibility_rule_sets (drive_id, version, rules, created_by) VALUES ($1,$2,$3,$4)`, [driveId, version, JSON.stringify(rules), auth.userId]);

  // Load students (current + alumni/lifecycle) - deterministic query
  // Persist job run (background job observability; spec 13: no unbounded sync)
  const job = await query<{ id: string }>(
    `INSERT INTO public.job_runs (job_id, status) VALUES ($1, 'running') RETURNING id`,
    [`tpo_eligibility_${driveId}_${version}`]
  );

  const students = await query<{
    user_id: string; roll: string; name: string; department: string | null;
    branch: string | null; graduation_year: number | null; cgpa: number | null;
    active_backlogs: number; cleared_backlogs: number; lifecycle_status: string;
    academic_status: string | null;
  }>(`SELECT u.id AS user_id, u.name, u.role,
          sd.roll, sd.department, sd.branch, sd.graduation_year, sd.cgpa,
          sd.active_backlogs, sd.cleared_backlogs, sd.lifecycle_status,
          sd.academic_status
     FROM public.users u
     JOIN public.student_details sd ON sd.user_id = u.id
    WHERE u.role = 'student'
      AND (sd.lifecycle_status IN ('CURRENT','GRADUATED','ALUMNI') OR sd.lifecycle_status IS NULL)`);

  // Evaluate each student
  const results = students.rows.map(s => {
    const r = evaluateStudent(s, rules);
    return { ...s, ...r };
  });

  // Persist rule set (return id) then evaluations (upsert per student)
  const rs = await query<{ id: string }>(
    `INSERT INTO public.tpo_eligibility_rule_sets (drive_id, version, rules, created_by)
     VALUES ($1,$2,$3,$4) RETURNING id`,
    [driveId, version, JSON.stringify(rules), auth.userId]);
  const ruleSetId = rs.rows[0].id;
  for (const s of results) {
    const evRes = await query<{ id: string }>(
      `INSERT INTO public.tpo_eligibility_evaluations (drive_id, rule_set_id, student_id, status, rule_results, failure_reasons, evaluated_at)
       VALUES ($1,$2,$3,$4,$5,$6,NOW())
       ON CONFLICT (drive_id, rule_set_id, student_id) DO UPDATE
         SET status = EXCLUDED.status, rule_results = EXCLUDED.rule_results,
             failure_reasons = EXCLUDED.failure_reasons, evaluated_at = NOW()
       RETURNING id`,
      [driveId, ruleSetId, s.user_id, s.status, JSON.stringify(s.rule_results), s.failure_reasons]
    );
    await recordMutationAudit({ actorId: auth.userId, roleContext: auth.role, action: "tpo_eligibility_evaluate", resource: "tpo_eligibility_evaluations", resourceId: evRes.rows[0].id, afterState: { student_id: s.user_id, status: s.status } });
  }

  const counts = results.reduce((acc, s) => { acc[s.status] = (acc[s.status] || 0) + 1; return acc; }, {} as Record<string, number>);
  await query(`UPDATE public.job_runs SET status='success', end_time=NOW(), records_affected=$1 WHERE job_id=$2`, [results.length, `tpo_eligibility_${driveId}_${version}`]);
  return ok({ drive_id: driveId, version, evaluated: results.length, counts, job_id: job.rows[0]?.id });
}

export const POST = withApiChain(implPost, {
  route: "/api/tpo/eligibility/run",
  auth: "user",
  requiredRole: ["tpo", "tpo", "tpo", "admin", "sysadmin"] as any,
  bodySchema: undefined,
  rateLimit: { keyPrefix: "tpo-eligibility-run", maxRequests: 10, windowMs: 60_000 },
});
