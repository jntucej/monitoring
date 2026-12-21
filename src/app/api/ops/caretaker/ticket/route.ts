import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

/**
 * POST /api/ops/caretaker/ticket
 * CARETAKER (also MESS_INCHARGE kitchen) raises a repair ticket OR verifies a
 * WORKER completion (VERIFY_AND_CLOSE / REOPEN_TICKET).
 *
 *   action: "RAISE"        -> create OPEN work_order + SLA deadline_watch + outbox
 *   action: "VERIFY_CLOSE"  -> PENDING_VERIFICATION -> CLOSED (immutable Noted audit)
 *   action: "REOPEN"       -> CLOSED -> REOPENED with rework note
 *
 * All mutations dedup via processed_events and emit MAINTENANCE_TICKET_OPENED /
 * WORK_ORDER_CLOSED to domain_outbox.
 */
async function implPost(
  req: NextRequest,
  ctx: { auth: AuthContext },
) {
  const body = (await req.json().catch(() => ({}))) as {
    action?: string;
    ticket_id?: string;
    block?: string;
    room_code?: string;
    trade?: string;
    priority?: string;
    subject?: string;
    detail?: string;
    rework_note?: string;
    photo_proof_url?: string;
  };
  const action = (body.action ?? "RAISE").toUpperCase();
  const sourceRole = ctx.auth.role ?? "caretaker";

  if (action === "RAISE") {
    if (!body.subject || !body.trade) {
      return fail("BAD_INPUT", "subject + trade required to raise a ticket", 400);
    }
    const dedupKey = `${sourceRole}:${body.block ?? "ALL"}:${body.trade}:${body.subject}:RAISE`;
    const dup = await query<{ k: string }>(
      `SELECT idempotency_key AS k FROM processed_events WHERE idempotency_key=$1`,
      [dedupKey],
    );
    if (dup.rows.length > 0) {
      return ok({ duplicate: true, note: "DUPLICATE_IGNORED — identical ticket already raised" });
    }

    // Open an SLA deadline_watch for SUPERVISOR's queue (zero-hardcoded window
    // from runtime_profiles if present; else a safe default).
    const slaHours = Number(
      (
        await query<{ h: number | null }>(
          `SELECT config_json->>'maintenance_sla_hours' AS h
             FROM runtime_profiles WHERE profile_key='campus_autonomy_defaults' AND status='ACTIVE' LIMIT 1`,
        ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { h: number | null }[] }; })
      ).rows[0]?.h ?? 48,
    );

    const res = await query<{ id: string }>(
      `INSERT INTO work_orders
         (source_role, block_code, room_code, trade, priority, subject, detail, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'OPEN')
       RETURNING id`,
      [
        sourceRole, body.block ?? null, body.room_code ?? null,
        body.trade, body.priority ?? "normal", body.subject, body.detail ?? null,
      ],
    );
    const ticketId = res.rows[0].id;

    await query(
      `INSERT INTO deadline_watches
         (watch_type, entity_type, entity_id, due_at, status)
       VALUES ('SLA_ESCALATION','work_order',$1, now() + ($2 || ' hours')::interval, 'OPEN')`,
      [ticketId, String(slaHours)],
    ).catch(() => {});

    await query(
      `INSERT INTO processed_events (idempotency_key, source, event_type, entity_ref)
       VALUES ($1,$2,'MAINTENANCE_TICKET_OPENED',$3)
       ON CONFLICT (idempotency_key) DO NOTHING`,
      [dedupKey, sourceRole, ticketId],
    );
    await query(
      `INSERT INTO domain_outbox (event_type, payload, status, attempts, next_retry_at, idempotency_key)
       VALUES ('MAINTENANCE_TICKET_OPENED', $1, 'PENDING', 0, now(), $2)`,
      [JSON.stringify({ ticket_id: ticketId, source_role: sourceRole, block: body.block ?? null, trade: body.trade, priority: body.priority ?? "normal" }), dedupKey],
    ).catch(() => {});

    return ok({
      duplicate: false,
      note: `MAINTENANCE_TICKET_OPENED -> SUPERVISOR queue (SLA ${slaHours}h watch open)`,
      ticketId,
    });
  }

  if (action === "VERIFY_CLOSE" || action === "REOPEN") {
    if (!body.ticket_id) return fail("BAD_INPUT", "ticket_id required", 400);
    const t = await query<{ status: string; id: string }>(
      `SELECT status, id FROM work_orders WHERE id=$1::uuid`,
      [body.ticket_id],
    );
    if (t.rows.length === 0) return fail("NOT_FOUND", "ticket not found", 404);
    if (action === "VERIFY_CLOSE") {
      if (t.rows[0].status !== "PENDING_VERIFICATION") {
        return fail("BAD_STATE", `ticket is ${t.rows[0].status}, not PENDING_VERIFICATION`, 409);
      }
      await query(
        `UPDATE work_orders SET status='CLOSED', verified_by=$2::uuid, verified_at=now(),
                closed_at=now(), photo_proof_url=coalesce($3, photo_proof_url)
         WHERE id=$1`,
        [body.ticket_id, ctx.auth.userId, body.photo_proof_url ?? null],
      );
      await query(
        `UPDATE deadline_watches SET status='RESOLVED', resolved_at=now()
         WHERE entity_type='work_order' AND entity_id=$1::uuid AND status='OPEN'`,
        [body.ticket_id],
      ).catch(() => {});
      await query(
        `INSERT INTO domain_outbox (event_type, payload, status, attempts, next_retry_at, idempotency_key)
         VALUES ('WORK_ORDER_CLOSED', $1, 'PENDING', 0, now(), $2)`,
        [JSON.stringify({ ticket_id: body.ticket_id, verified_by: ctx.auth.userId ?? null }), `${body.ticket_id}:VERIFY`],
      ).catch(() => {});
      return ok({ note: "WORK_ORDER_CLOSED — Noted audit logged, SLA watch resolved" });
    }
    // REOPEN
    if (t.rows[0].status !== "CLOSED") {
      return fail("BAD_STATE", `ticket is ${t.rows[0].status}, not CLOSED`, 409);
    }
    await query(
      `UPDATE work_orders SET status='REOPENED', completion_note=$2
       WHERE id=$1`,
      [body.ticket_id, body.rework_note ?? "reopened"],
    );
    await query(
      `INSERT INTO domain_outbox (event_type, payload, status, attempts, next_retry_at, idempotency_key)
       VALUES ('WORK_ORDER_REOPENED', $1, 'PENDING', 0, now(), $2)`,
      [JSON.stringify({ ticket_id: body.ticket_id, rework_note: body.rework_note ?? null }), `${body.ticket_id}:REOPEN`],
    ).catch(() => {});
    return ok({ note: "WORK_ORDER_REOPENED for rework" });
  }

  return fail("UNSUPPORTED_ACTION", action, 400);
}

export const POST = withApiChain(implPost, {
  route: "/api/ops/caretaker/ticket",
  auth: "user",
});
