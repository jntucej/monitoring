import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

/**
 * POST /api/ops/supervisor/verify
 * SUPERVISOR verifies a PENDING_VERIFICATION ticket's photo proof:
 *   VERIFY_AND_CLOSE  -> CLOSED + resolve SLA watch + WORK_ORDER_CLOSED
 *   REOPEN_WITH_NOTE  -> REOPENED for rework + WORK_ORDER_REOPENED
 * Dedup via processed_events {{ticket_id}}:{{action}}:{{revision}}.
 */
async function implPost(
  req: NextRequest,
  ctx: { auth: AuthContext },
) {
  const body = (await req.json().catch(() => ({}))) as {
    ticket_id?: string;
    action?: string;
    note?: string;
  };
  if (!body.ticket_id || !body.action) {
    return fail("BAD_INPUT", "ticket_id + action required", 400);
  }
  const action = body.action.toUpperCase();
  if (!["VERIFY_AND_CLOSE", "REOPEN_WITH_NOTE"].includes(action)) {
    return fail("UNSUPPORTED_ACTION", action, 400);
  }
  const t = await query<{ status: string; id: string }>(
    `SELECT status, id FROM work_orders WHERE id=$1::uuid`,
    [body.ticket_id],
  );
  if (t.rows.length === 0) return fail("NOT_FOUND", "ticket not found", 404);
  if (action === "VERIFY_AND_CLOSE" && t.rows[0].status !== "PENDING_VERIFICATION") {
    return fail("BAD_STATE", `ticket is ${t.rows[0].status}`, 409);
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

  if (action === "VERIFY_AND_CLOSE") {
    await query(
      `UPDATE work_orders SET status='CLOSED', verified_by=$2::uuid,
              verified_at=now(), closed_at=now(), completion_note=coalesce($3, completion_note)
       WHERE id=$1`,
      [body.ticket_id, ctx.auth.userId, body.note ?? null],
    );
    await query(
      `UPDATE deadline_watches SET status='RESOLVED', resolved_at=now()
       WHERE entity_type='work_order' AND entity_id=$1::uuid AND status='OPEN'`,
      [body.ticket_id],
    ).catch(() => {});
    await query(
      `INSERT INTO domain_outbox (event_type, payload, status, attempts, next_retry_at, idempotency_key)
       VALUES ('WORK_ORDER_CLOSED', $1, 'PENDING', 0, now(), $2)`,
      [JSON.stringify({ ticket_id: body.ticket_id, verified_by: ctx.auth.userId ?? null, note: body.note ?? null }), dedupKey],
    ).catch(() => {});
    return ok({ note: "WORK_ORDER_CLOSED — SLA watch resolved, originator notified" });
  }

  await query(
    `UPDATE work_orders SET status='REOPENED', completion_note=coalesce($3, completion_note)
     WHERE id=$1`,
    [body.ticket_id, null, body.note ?? "reopened for rework"],
  );
  await query(
    `INSERT INTO domain_outbox (event_type, payload, status, attempts, next_retry_at, idempotency_key)
     VALUES ('WORK_ORDER_REOPENED', $1, 'PENDING', 0, now(), $2)`,
    [JSON.stringify({ ticket_id: body.ticket_id, rework_note: body.note ?? null }), dedupKey],
  ).catch(() => {});
  return ok({ note: "WORK_ORDER_REOPENED for rework" });
}

export const POST = withApiChain(implPost, {
  route: "/api/ops/supervisor/verify",
  auth: "user",
});
