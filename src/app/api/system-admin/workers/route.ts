// src/app/api/system-admin/workers/route.ts
// Worker/scheduler monitoring from the real `scheduled_jobs` table (if present).
// Never fabricates jobs: reports the table as unavailable when it doesn't exist.

import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import type { QueryResultRow } from "pg";

async function pgSafe<T extends QueryResultRow = any>(sql: string) {
  try {
    const result = await query<T>(sql);
    return { ok: true, rows: result.rows } as const;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { ok: false, error: message } as const;
  }
}

async function GET(req: NextRequest) {
  const tableExists = await pgSafe<{ exists: string }>(
    `SELECT to_regclass('public.scheduled_jobs') AS exists`
  );

  let jobs: Array<{
    id: string;
    name: string;
    category: string | null;
    priority: string | null;
    enabled: boolean | null;
    lastRun: string | null;
    lastStatus: string | null;
    runsTotal: number | null;
    runsFailed: number | null;
    successRate: number | null;
    avgDurationMs: number | null;
  }> = [];

  let available = false;
  let source: "postgres" | "unavailable" = "unavailable";
  let error: string | undefined;

  if (tableExists.ok && tableExists.rows[0]?.exists) {
    available = true;
    source = "postgres";
    const jobsRes = await pgSafe<{
      id: string;
      name: string;
      category: string | null;
      priority: string | null;
      enabled: boolean | null;
      last_run: string | null;
      last_status: string | null;
      runs_total: string | null;
      runs_failed: string | null;
      success_rate: string | null;
      avg_duration_ms: string | null;
    }>(
      `SELECT id, name, category, priority, enabled, last_run, last_status,
              runs_total, runs_failed, success_rate, avg_duration_ms
       FROM public.scheduled_jobs ORDER BY name`
    );
    if (jobsRes.ok) {
      jobs = jobsRes.rows.map((r) => ({
        id: r.id,
        name: r.name,
        category: r.category,
        priority: r.priority,
        enabled: r.enabled,
        lastRun: r.last_run ?? null,
        lastStatus: r.last_status ?? null,
        runsTotal: r.runs_total ? Number(r.runs_total) : null,
        runsFailed: r.runs_failed ? Number(r.runs_failed) : null,
        successRate: r.success_rate ? Number(r.success_rate) : null,
        avgDurationMs: r.avg_duration_ms ? Number(r.avg_duration_ms) : null,
      }));
    } else {
      error = jobsRes.error;
    }
  } else {
    error = tableExists.error ?? "scheduled_jobs table not found";
  }

  const total = jobs.length;
  const running = jobs.filter((j) => j.lastStatus === "RUNNING").length;
  const failed = jobs.filter((j) => j.lastStatus === "FAILED").length;
  const queued = jobs.filter((j) => j.lastStatus === "QUEUED").length;
  const succeeded = jobs.filter((j) => j.lastStatus === "SUCCESS").length;

  return NextResponse.json({
    schema: "system-admin.workers.v1",
    generatedAt: new Date().toISOString(),
    available,
    source,
    error,
    summary: { total, running, failed, queued, succeeded },
    jobs,
  });
}

const wrapped = withAuthorization(async (req: NextRequest) => {
  return GET(req);
}, {  requiredRole: ["admin", "sysadmin"]  });
export { wrapped as GET };
