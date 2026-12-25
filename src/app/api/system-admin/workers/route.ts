// src/app/api/system-admin/workers/route.ts
// Worker/scheduler monitoring from the real `scheduled_jobs` table (if present).
// Never fabricates jobs: reports the table as unavailable when it doesn't exist.

import { NextRequest, NextResponse } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { query } from "@/lib/postgres";
import type { QueryResultRow } from "pg";

async function pgSafe<T extends QueryResultRow = any>(sql: string, params: any[] = []) {
  try {
    const result = await query<T>(sql, params);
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

 // ── POST: manually trigger or retry a scheduled job ──
 async function POST(req: NextRequest) {
   let body: { id?: string; action?: string };
   try {
     body = await req.json();
   } catch {
     return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
   }

   const { id, action } = body;
   if (!id || typeof id !== "string") {
     return NextResponse.json({ error: "job id is required" }, { status: 400 });
   }
   if (action !== "trigger" && action !== "retry") {
     return NextResponse.json({ error: 'action must be "trigger" or "retry"' }, { status: 400 });
   }

   const jobRes = await pgSafe<{ id: string; name: string; enabled: boolean | null }>(
     `SELECT id, name, enabled FROM public.scheduled_jobs WHERE id = $1`,
     [id]
   );
   if (!jobRes.ok || !jobRes.rows[0]) {
     return NextResponse.json({ error: `Job "${id}" not found` }, { status: 404 });
   }

   try {
     // Queue a pending run rather than claiming RUNNING — this endpoint triggers
     // / retries a job asynchronously; it never executes synchronously, so a
     // RUNNING row would be orphaned forever (no worker updates end_time/status).
     await query(
       `INSERT INTO public.job_runs (job_id, status, start_time, records_affected, error_message)
        VALUES ($1, 'pending', NOW(), NULL, NULL)`,
       [id]
     );
   } catch (err) {
     return NextResponse.json(
       { error: err instanceof Error ? err.message : `Failed to ${action} job` },
       { status: 500 }
     );
   }

   return NextResponse.json({
     schema: "system-admin.workers.v1",
     action,
     id,
     job: jobRes.rows[0].name,
     ok: true,
   });
 }

const wrapped = withAuthorization(async (req: NextRequest) => {
  if (req.method === "GET") return GET(req);
  if (req.method === "POST") return POST(req);
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}, {  requiredRole: ["admin", "sysadmin"]  });
export { wrapped as GET, wrapped as POST };
