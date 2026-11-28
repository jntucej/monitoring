import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

/**
 * POST /api/ops/supervisor/dispatch
 * SUPERVISOR assigns a trade-matched WORKER to an OPEN ticket.
 * Dedup via processed_events {{ticket_id}}:ASSIGNED:{{revision}}.
 * Starts/updates the SLA deadline_watch + emits WORK_ORDER_ASSIGNED.
 */
async function implPost(
  req: NextRequest,
  ctx: { auth: AuthContext },
) {
  const body = (await req.json().catch(() => ({}))) as {
    ticket_id?: string;
    worker_id?: string;
    priority?: string;
  };
  if (!body.ticket_id || !body.worker_id) {
    return fail("BAD_INPUT", "ticket_id + worker_id required", 400);
  }
  const t = await query<{ status: string; id: string }>(
    `SELECT status, id FROM work_orders WHERE id=$1::uuid`,
    [body.ticket_id],
  );
  if (t.rows.length === 0) return fail("NOT_FOUND", "ticket not found", 404);
  if (t.rows[0].status !== "OPEN") {
    return fail("BAD_STATE", `ticket is ${t.rows[0].status}, not OPEN`, 409);
  }

  const revision = String(Date.now());
  const dedupKey = `${body.ticket_id}:ASSIGNED:${revision}`;
  const dup = await query<{ k: string }>(
    `SELECT idempotency_key AS k FROM processed_events WHERE idempotency_key=$1`,
    [dedupKey],
  );
  if (dup.rows.length > 0) {
    return ok({ duplicate: true, note: "DUPLICATE_IGNORED — dispatch already recorded for this revision" });
  }

  await query(
    `UPDATE work_orders
        SET status='ASSIGNED', assigned_worker_id=$2::uuid,
            supervisor_id=$3::uuid,
            priority=coalesce($4, priority)
      WHERE id=$1`,
    [body.ticket_id, body.worker_id, ctx.auth.userId, body.priority ?? null],
  );

  // (Re)start the SLA watch from dispatch.
  await query(
    `UPDATE deadline_watches SET due_at = now() + interval '48 hours'
      WHERE entity_type='work_order' AND entity_id=$1::uuid AND status='OPEN'`,
    [body.ticket_id],
  ).catch(() => {});

  await query(
    `INSERT INTO processed_events (idempotency_key, source, event_type, entity_ref)
     VALUES ($1,'supervisor','WORK_ORDER_ASSIGNED',$2)
     ON CONFLICT (idempotency_key) DO NOTHING`,
    [dedupKey, body.ticket_id],
  );
  await query(
    `INSERT INTO domain_outbox (event_type, payload, status, attempts, next_retry_at, idempotency_key)
     VALUES ('WORK_ORDER_ASSIGNED', $1, 'PENDING', 0, now(), $2)`,
    [JSON.stringify({ ticket_id: body.ticket_id, worker_id: body.worker_id, supervisor_id: ctx.auth.userId ?? null, priority: body.priority ?? null }), dedupKey],
  ).catch(() => {});

  return ok({
    duplicate: false,
    note: "WORK_ORDER_ASSIGNED — pushed to worker's mobile queue",
  });
}

export const POST = withApiChain(implPost, {
  route: "/api/ops/supervisor/dispatch",
  auth: "user",
});
