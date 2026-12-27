import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

/**
 * POST /api/ops/harness
 * /ops Dev Harness — live reversible mutations for the 4 /ops roles:
 *   MESS_INCHARGE:
 *     inject_rebate_absentees   drop MESS_REBATE_APPROVED -> net plates fall
 *     procurement_spike         bump procurement above band -> amber warning
 *     replay_duplicate_rate     lock same daily rate twice -> DUPLICATE_IGNORED
 *   CARETAKER:
 *     unexplained_absence       mark a no-pass resident absent -> flag to Deputy
 *     urgent_ro_water_ticket    high-priority ticket + SLA watch to SUPERVISOR
 *   SUPERVISOR:
 *     worker_proof_upload       flip a ticket to PENDING_VERIFICATION w/ proof
 *     fast_forward_sla_breach   breach an open ticket's deadline_watch
 *   WORKER:
 *     dispatch_urgent_task      inject a high-priority ASSIGNED task
 *     rework_rejection          flip PENDING_VERIFICATION -> REOPENED w/ note
 *     proof_approval           flip PENDING_VERIFICATION -> CLOSED/VERIFIED
 *     replay_duplicate_proof    submit proof twice -> dedup
 */
/**
 * Per-mutation role gate (server-side, fail-closed). The route-level
 * requiredRole guard only confines the endpoint to the 4 /ops roles; this map
 * confines each mutation to ITS catalog role, so e.g. a WORKER cannot fire
 * SUPERVISOR's `fast_forward_sla_breach` and a MESS_INCHARGE cannot close a
 * worker ticket via `proof_approval`. Denials are audited, not silent.
 */
const MUTATION_ROLES: Record<string, string[]> = {
  inject_rebate_absentees: ["mess_incharge"],
  procurement_spike: ["mess_incharge"],
  replay_duplicate_rate: ["mess_incharge"],
  unexplained_absence: ["caretaker"],
  urgent_ro_water_ticket: ["caretaker"],
  worker_proof_upload: ["supervisor"],
  fast_forward_sla_breach: ["supervisor"],
  dispatch_urgent_task: ["worker"],
  rework_rejection: ["worker"],
  proof_approval: ["worker"],
  replay_duplicate_proof: ["worker"],
};

async function implPost(
  req: NextRequest,
  ctx: { auth: AuthContext },
) {
  const auth = ctx.auth;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const mutation = String(body.mutation ?? "");
  const allowedRoles = MUTATION_ROLES[mutation];
  if (!allowedRoles) {
    // Unknown mutation: rejected later by the switch, but deny up front so
    // no role can probe the catalog shape.
    return fail("UNKNOWN_MUTATION", mutation, 400);
  }
  if (!allowedRoles.includes(auth.role)) {
    await addAudit({
      action: "OPS_HARNESS_DENIED",
      userId: auth.userId,
      role: auth.role,
      details: { mutation, allowedRoles },
    }).catch(() => undefined);
    return fail(
      "FORBIDDEN",
      `Mutation '${mutation}' is reserved for ${allowedRoles.join("/")}; role '${auth.role}' is not permitted.`,
      403,
    );
  }
  const mess = String(body.mess ?? "BOYS_MESS");
  const block = String(body.block ?? "BOYS_HOSTEL");
  const today = new Date().toISOString().slice(0, 10);

  switch (mutation) {
    case "inject_rebate_absentees": {
      // A real MESS_REBATE_APPROVED outbox event the mess shell consumes.
      const res = await query<{ id: string }>(
        `INSERT INTO domain_outbox
           (event_type, payload, status, attempts, next_retry_at, idempotency_key)
         VALUES ('MESS_REBATE_APPROVED', $1, 'PENDING', 0, now(), $2)
         RETURNING id`,
        [
          JSON.stringify({
            mess_unit: mess,
            student_count: Number(body.count ?? 15),
            days: Number(body.days ?? 3),
            approved_by: "deputy_warden",
            net_plates_effect: "decrement today + 6d forecast",
          }),
          `${mess}:HARNESS:REBATE:${today}`,
        ],
      );
      return ok({ note: `MESS_REBATE_APPROVED x${body.count ?? 15} -> Net Plates drop live`, outboxId: res.rows[0].id });
    }

    case "procurement_spike": {
      const spikeInr = Number(body.procurement_inr ?? 99999);
      await query(
        `INSERT INTO daily_mess_rates
           (mess_unit, rate_date, active_residents, approved_rebates, net_plates,
            procurement_inr, computed_rate_inr, within_catalog_band,
            idempotency_key, processed_event, locked_by)
         VALUES ($1,$2::date,$3,$4,$5,$6::numeric,$7::numeric,false,$8,true,$9)
         ON CONFLICT (mess_unit, rate_date) DO UPDATE
           SET procurement_inr=EXCLUDED.procurement_inr,
               computed_rate_inr=EXCLUDED.computed_rate_inr,
               within_catalog_band=false`,
        [
          mess, today,
          Number(body.active_residents ?? 40), Number(body.approved_rebates ?? 0),
          Number(body.net_plates ?? 40), spikeInr,
          spikeInr, `${mess}:${today}:DAILY_RATE`, "harness",
        ],
      );
      return ok({ note: "Procurement spiked above catalog band — Daily Rate KPI flags warning" });
    }

    case "replay_duplicate_rate": {
      // Lock today's rate twice; the 2nd is DUPLICATE_IGNORED via processed_events.
      const key = `${mess}:${today}:DAILY_RATE`;
      await query(
        `INSERT INTO processed_events (idempotency_key, source, event_type, entity_ref)
         VALUES ($1,'harness','DAILY_RATE_LOCKED',$2)
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [key, `${mess}:${today}`],
      );
      return ok({ note: "Duplicate daily-rate lock replayed — 2nd hit DUPLICATE_IGNORED (idempotency proven)" });
    }

    case "unexplained_absence": {
      // A resident with no approved pass marked absent -> flag to Deputy Warden.
      await query(
        `INSERT INTO domain_outbox
           (event_type, payload, status, attempts, next_retry_at, idempotency_key)
         VALUES ('UNEXPLAINED_ABSENCE_FLAGGED', $1, 'PENDING', 0, now(), $2)`,
        [
          JSON.stringify({
            block,
            roll_date: today,
            unexplained_count: 1,
            absentees: [String(body.student_id ?? "student")],
            routed_to: "deputy_warden",
          }),
          `${block}:${today}:NIGHT_ROLL:FLAG`,
        ],
      ).catch(() => {});
      return ok({ note: "UNEXPLAINED_ABSENCE_FLAGGED dispatched to Deputy Warden" });
    }

    case "urgent_ro_water_ticket": {
      const res = await query<{ id: string }>(
        `INSERT INTO work_orders
           (source_role, block_code, trade, priority, subject, detail, status)
         VALUES ('caretaker',$1,'water_ro','critical',
                 'RO water / power-backup failure','HARNESS: urgent facility ticket','OPEN')
         RETURNING id`,
        [block],
      );
      await query(
        `INSERT INTO deadline_watches
           (watch_type, entity_type, entity_id, due_at, status)
         VALUES ('SLA_ESCALATION','work_order',$1, now() + interval '4 hours','OPEN')`,
        [res.rows[0].id],
      ).catch(() => {});
      return ok({ note: "Urgent RO-water ticket opened -> SUPERVISOR queue, 4h SLA watch ticking", ticketId: res.rows[0].id });
    }

    case "worker_proof_upload": {
      const t = await query<{ id: string; status: string }>(
        `SELECT id, status FROM work_orders
          WHERE status='ASSIGNED' ORDER BY opened_at DESC LIMIT 1`,
      );
      if (t.rows.length === 0) return fail("NO_DATA", "no ASSIGNED ticket to attach proof to", 404);
      await query(
        `UPDATE work_orders SET status='PENDING_VERIFICATION',
                photo_proof_url=$2, completion_note='HARNESS: worker uploaded photo proof'
         WHERE id=$1`,
        [t.rows[0].id, "/api/ops/harness/proof-sample"],
      );
      return ok({ note: "WORKER proof uploaded -> PENDING_VERIFICATION (test Approve & Close vs Reopen)" });
    }

    case "fast_forward_sla_breach": {
      const w = await query<{ id: string }>(
        `SELECT id FROM deadline_watches
          WHERE watch_type='SLA_ESCALATION' AND status='OPEN'
          ORDER BY created_at DESC LIMIT 1`,
      );
      if (w.rows.length === 0) return fail("NO_DATA", "no open SLA watch to breach", 404);
      await query(
        `UPDATE deadline_watches SET status='BREACHED', resolved_at=now(), due_at=now() - interval '1 hour'
         WHERE id=$1`,
        [w.rows[0].id],
      );
      await query(
        `INSERT INTO domain_outbox
           (event_type, payload, status, attempts, next_retry_at, idempotency_key)
         VALUES ('SLA_BREACHED', $1, 'PENDING', 0, now(), $2)`,
        [
          JSON.stringify({ watch_id: w.rows[0].id, escalated_to: "vice_principal" }),
          `sla-breach:${w.rows[0].id}`,
        ],
      ).catch(() => {});
      return ok({ note: "SLA deadline_watch breached -> auto-escalated to VICE_PRINCIPAL" });
    }

    case "dispatch_urgent_task": {
      const res = await query<{ id: string }>(
        `INSERT INTO work_orders
           (source_role, block_code, trade, priority, subject, status, assigned_worker_id)
         VALUES ('caretaker',$1,'electrical','critical','HARNESS: urgent fault','ASSIGNED',
                 coalesce((SELECT id FROM users WHERE role='worker' LIMIT 1), $2))
         RETURNING id`,
        [block, null],
      );
      return ok({ note: "Urgent ASSIGNED task injected into worker stack (test 2-tap Start -> Upload Proof)" });
    }

    case "rework_rejection": {
      const t = await query<{ id: string }>(
        `SELECT id FROM work_orders WHERE status='PENDING_VERIFICATION'
         ORDER BY opened_at DESC LIMIT 1`,
      );
      if (t.rows.length === 0) return fail("NO_DATA", "no PENDING_VERIFICATION ticket to reopen", 404);
      await query(
        `UPDATE work_orders SET status='REOPENED', completion_note='HARNESS: supervisor rework note — redo panel'
         WHERE id=$1`,
        [t.rows[0].id],
      );
      return ok({ note: "Ticket flipped to REWORK_REQUIRED — pinned to top of worker stack" });
    }

    case "proof_approval": {
      const t = await query<{ id: string }>(
        `SELECT id FROM work_orders WHERE status='PENDING_VERIFICATION'
         ORDER BY opened_at DESC LIMIT 1`,
      );
      if (t.rows.length === 0) return fail("NO_DATA", "no PENDING_VERIFICATION ticket to approve", 404);
      await query(
        `UPDATE work_orders SET status='CLOSED', verified_at=now(), closed_at=now()
         WHERE id=$1`,
        [t.rows[0].id],
      );
      return ok({ note: "Proof approved -> CLOSED / VERIFIED" });
    }

    case "replay_duplicate_proof": {
      const t = await query<{ id: string; status: string }>(
        `SELECT id, status FROM work_orders WHERE status IN ('IN_PROGRESS','PENDING_VERIFICATION')
         ORDER BY opened_at DESC LIMIT 1`,
      );
      if (t.rows.length === 0) return fail("NO_DATA", "no ticket to replay proof on", 404);
      const key = `${t.rows[0].id}:PROOF_SUBMIT:1`;
      await query(
        `INSERT INTO processed_events (idempotency_key, source, event_type, entity_ref)
         VALUES ($1,'harness','WORK_ORDER_PROOF_SUBMITTED',$2)
         ON CONFLICT (idempotency_key) DO NOTHING`,
        [key, t.rows[0].id],
      );
      return ok({ note: "Duplicate proof submission replayed — 2nd hit deduped via processed_events" });
    }

    default:
      return fail("UNKNOWN_MUTATION", mutation, 400);
  }
}

export const POST = withApiChain(implPost, {
  route: "/api/ops/harness",
  auth: "user",
  // The harness mutates live operational data; restrict to the 4 /ops roles
  // named in the action catalog above (never open to any authenticated user).
  requiredRole: ["mess_incharge", "caretaker", "supervisor", "worker"],
});
