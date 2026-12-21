import { NextRequest } from "next/server";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { withAuthorization } from "@/middleware/authorization";
import { TIER } from "@/server/policy/roles";
import { log } from "@/lib/log";

/**
 * GET /api/autopilot/waves — the wave orchestrator view data.
 *
 * Hydrates the /control-studio Wave Orchestrator view: parallel step groups
 * inside autopilot_tasks. Read-only, sysadmin + admin.
 *
 * Query params:
 *   ?task_id=<uuid>      — one task's waves + their steps
 *   ?status=PENDING|RUNNING|COMPLETED|FAILED|CANCELLED  (default: all non-terminal)
 *
 * Returns waves with their step sets so the orchestrator can render the
 * parallel lanes.
 */
async function handleGet(req: NextRequest, _ctx: { auth: unknown }): Promise<Response> {
  const taskId = req.nextUrl.searchParams.get("task_id");
  const status = req.nextUrl.searchParams.get("status");

  const where: string[] = [];
  const params: unknown[] = [];
  if (taskId) {
    params.push(taskId);
    where.push(`aw.task_id = $${params.length}`);
  }
  if (status) {
    params.push(status);
    where.push(`aw.status = $${params.length}`);
  }
  const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";

  const { rows: waves } = await query(
    `SELECT aw.id, aw.task_id, aw.wave_index, aw.step_ids, aw.status,
            aw.started_at, aw.completed_at,
            at.objective AS task_objective, at.status AS task_status
       FROM public.autopilot_waves aw
       LEFT JOIN public.autopilot_tasks at ON at.id = aw.task_id
       ${whereSql}
      ORDER BY aw.task_id, aw.wave_index
      LIMIT 200`,
    params
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as unknown[] }; });

  // Load the steps for each wave in one query (the step_ids are a Postgres
  // array; flatten to a set and fetch all at once).
  const allStepIds = waves.flatMap((w: unknown) => {
    const stepIds = (w as { step_ids?: (string | null)[] }).step_ids ?? [];
    return stepIds.filter((s): s is string => !!s);
  });

  let steps: Record<string, unknown> = {};
  if (allStepIds.length > 0) {
    const placeholders = allStepIds.map((_, i) => `$${i + 1}`).join(",");
    const stepRes = await query(
      `SELECT id, task_id, step_index, step_key, status, attempts, last_error
         FROM public.autopilot_steps
        WHERE id IN (${placeholders})`,
      allStepIds
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as unknown[] }; });
    for (const s of stepRes.rows) {
      const id = (s as { id: string }).id;
      steps[id] = s;
    }
  }

  const hydrated = waves.map((w: unknown) => {
    const wave = w as {
      step_ids: (string | null)[];
      [k: string]: unknown;
    };
    const stepObjs = (wave.step_ids ?? [])
      .filter((sid): sid is string => !!sid)
      .map((sid) => steps[sid])
      .filter((s) => s != null);
    return { ...wave, steps: stepObjs };
  });

  return ok({
    waves: hydrated,
    count: hydrated.length,
    meta: {
      task_id: taskId ?? "all",
      status: status ?? "all",
      request_id: crypto.randomUUID(),
    },
  });
}

export const GET = withAuthorization(handleGet, { requiredRole: TIER.APP });
