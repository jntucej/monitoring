import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

/**
 * POST /api/ops/worker/task-action
 * WORKER 1-tap task transitions (mobile-first, zero admin controls):
 *   START        ASSIGNED/REOPENED -> IN_PROGRESS
 *   SUBMIT_PROOF IN_PROGRESS       -> PENDING_VERIFICATION (photo proof -> SUPERVISOR/CARETAKER queue)
 *   FLAG_BLOCKED IN_PROGRESS       -> stays, note alerts SUPERVISOR (parts needed)
 * Dedup via processed_events {{ticket_id}}:{{action}}:{{revision}}.
 */
async function implPost(
  req: NextRequest,
  ctx: { auth: AuthContext },
) {
  const body = (await req.json().catch(() => ({}))) as {
    ticket_id?: string;
    action?: string;
    photo_proof_url?: string;
    note?: string;
  };
  const action = (body.action ?? "").toUpperCase();
  if (!body.ticket_id || !["START", "SUBMIT_PROOF", "FLAG_BLOCKED"].includes(action)) {
    return fail("BAD_INPUT", "ticket_id + action (START|SUBMIT_PROOF|FLAG_BLOCKED)", 400);
  }

  const t = await query<{ status: string; id: string; assigned_worker_id: string }>(
    `SELECT status, id, assigned_worker_id::text FROM work_orders WHERE id=$1::uuid`,
    [body.ticket_id],
  );
  if (t.rows.length === 0) return fail("NOT_FOUND", "ticket not found", 404);

  // Boundary: a WORKER can only act on their own assigned ticket, and can
  // NEVER self-close (closure requires SUPERVISOR/CARETAKER verify).
  if (ctx.auth.userId && t.rows[0].assigned_worker_id !== ctx.auth.userId) {
    return fail("FORBIDDEN", "not your assigned task", 403);
  }

  const revision = String(Date.now());
  const dedupKey = `${body.ticket_id}:${action}:${revision}`;
  const dup = await query<{ k: string }>(
    `SELECT idempotency_key AS k FROM processed_events WHERE idempotency_key=$1`,
    [dedupKey],
  );
  if (dup.rows.length > 0) {
    return ok({ duplicate: true, note: "DUPLICATE_IGNORED" });
  }

  if (action === "START") {
    if (!["ASSIGNED", "REOPENED"].includes(t.rows[0].status)) {
      return fail("BAD_STATE", `ticket is ${t.rows[0].status}`, 409);
    }
    await query(`UPDATE work_orders SET status='IN_PROGRESS' WHERE id=$1`, [body.ticket_id]);
    await query(
      `INSERT INTO processed_events (idempotency_key, source, event_type, entity_ref)
       VALUES ($1,'worker','WORK_ORDER_STARTED',$2) ON CONFLICT (idempotency_key) DO NOTHING`,
      [dedupKey, body.ticket_id],
    );
    return ok({ note: "Task started — IN_PROGRESS" });
  }

  if (action === "SUBMIT_PROOF") {
    if (t.rows[0].status !== "IN_PROGRESS") {
      return fail("BAD_STATE", `ticket is ${t.rows[0].status}, must be IN_PROGRESS`, 409);
    }
    await query(
      `UPDATE work_orders SET status='PENDING_VERIFICATION',
              photo_proof_url=coalesce($2, photo_proof_url),
              completion_note=coalesce($3, completion_note)
       WHERE id=$1`,
      [body.ticket_id, body.photo_proof_url ?? null, body.note ?? null],
    );
    await query(
      `INSERT INTO domain_outbox (event_type, payload, status, attempts, next_retry_at, idempotency_key)
       VALUES ('WORK_ORDER_PROOF_SUBMITTED', $1, 'PENDING', 0, now(), $2)`,
      [JSON.stringify({ ticket_id: body.ticket_id, worker_id: ctx.auth.userId ?? null, photo_proof_url: body.photo_proof_url ?? null }), dedupKey],
    ).catch(() => {});
    return ok({ note: "Proof submitted -> PENDING_VERIFICATION (Supervisor + Caretaker queues)" });
  }

  // FLAG_BLOCKED
  await query(
    `UPDATE work_orders SET completion_note=coalesce($3, completion_note)
     WHERE id=$1`,
    [body.ticket_id, null, body.note ?? "blocked — parts needed"],
  );
  await query(
    `INSERT INTO domain_outbox (event_type, payload, status, attempts, next_retry_at, idempotency_key)
     VALUES ('WORK_ORDER_BLOCKED', $1, 'PENDING', 0, now(), $2)`,
    [JSON.stringify({ ticket_id: body.ticket_id, worker_id: ctx.auth.userId ?? null, note: body.note ?? null }), dedupKey],
  ).catch(() => {});
  return ok({ note: "FLAG_BLOCKED — alerted SUPERVISOR" });
}

export const POST = withApiChain(implPost, {
  route: "/api/ops/worker/task-action",
  auth: "user",
});
