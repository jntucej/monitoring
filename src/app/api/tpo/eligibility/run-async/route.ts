// /api/tpo/eligibility/run-async/route.ts
// Spec 5.4: background evaluation, not synchronous HTTP.
// Uses job_runs for observability + returns a job id.
import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { query } from "@/lib/postgres";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";

async function implPost(req: NextRequest, ctx: { auth: AuthContext; body: unknown }) {
  const { auth, body } = ctx as { auth: AuthContext; body: any };
  const driveId = body?.drive_id;
  if (!driveId) return fail("VALIDATION_ERROR", "drive_id required", 400);

  // Create a rule set (versioned) from drive config
  const d = await query<{
    eligible_batches: number[]; eligible_departments: string[]; eligible_branches: string[];
    min_cgpa: number | null; active_backlogs_allowed: boolean; historical_backlogs_allowed: boolean; education_gap_allowed: boolean;
  }>(`SELECT eligible_batches, eligible_departments, eligible_branches, min_cgpa, active_backlogs_allowed, historical_backlogs_allowed, education_gap_allowed FROM public.tpo_placement_drives WHERE id=$1`, [driveId]);
  if (d.rows.length === 0) return fail("NOT_FOUND", "drive not found", 404);

  const v = await query<{ maxv: number }>(`SELECT COALESCE(MAX(version),0) AS maxv FROM public.tpo_eligibility_rule_sets WHERE drive_id=$1`, [driveId]);
  const version = Number(d.rows.length ? v.rows[0].maxv : 0) + 1;
  const rules = {
    eligible_batches: d.rows[0].eligible_batches ?? [],
    eligible_departments: d.rows[0].eligible_departments ?? [],
    eligible_branches: d.rows[0].eligible_branches ?? [],
    min_cgpa: d.rows[0].min_cgpa ?? null,
    active_backlogs_allowed: d.rows[0].active_backlogs_allowed ?? false,
    historical_backlogs_allowed: d.rows[0].historical_backlogs_allowed ?? true,
    education_gap_allowed: d.rows[0].education_gap_allowed ?? true,
  };
  const rs = await query<{ id: string }>(
    `INSERT INTO public.tpo_eligibility_rule_sets (drive_id, version, rules, created_by) VALUES ($1,$2,$3,$4) RETURNING id`,
    [driveId, version, JSON.stringify(rules), auth.userId]
  );

  const job = await query<{ id: string }>(
    `INSERT INTO public.job_runs (job_id, status, start_time) VALUES ($1,'running',NOW())`,
    [`tpo_eligibility_${driveId}_${version}`]
  );

  // Kick off background evaluation (fire-and-forget, non-blocking response)
  const { runEligibilityForDrive } = await import("@/lib/tpo/eligibility-worker");
  runEligibilityForDrive(driveId, rs.rows[0].id, version).catch(async (e) => {
    await query(`UPDATE public.job_runs SET status='failed', end_time=NOW(), error_message=$1 WHERE job_id=$2`, [String(e), job.rows[0].id]);
  });

  return ok({ job_id: job.rows[0].id, drive_id: driveId, rule_set_id: rs.rows[0].id, version, status: "running" }, 202);
}

export const POST = withApiChain(implPost, {
  route: "/api/tpo/eligibility/run-async",
  auth: "user",
  requiredRole: ["tpo", "tpo", "tpo", "admin", "sysadmin"] as any,
  rateLimit: { keyPrefix: "tpo-elig-async", maxRequests: 10, windowMs: 60_000 },
});
