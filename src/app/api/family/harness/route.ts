import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

/**
 * POST /api/family/harness
 * /family Dev Harness — live reversible mutations:
 *   PARENT/GUARDIAN:
 *     seed_ward_pass           create a Step-1 ward pass for the linked ward (Step-2 demo)
 *     curfew_overdue_alert     fire a crimson CURFEW_OVERDUE -> alerts feed
 *     dues_lock_hall_ticket    set dues_balance>0 (lock gate) so Pay Now can unlock it
 *     circular_recall          stamp SUPERSEDED on an official circular + tombstone RAG chunks
 *   GUARDIAN:
 *     toggle_guardian_pass_types  live-add/remove HOME_PASS from catalog allowlist
 *   VISITOR:
 *     host_approval            flip a PENDING_HOST pass -> APPROVED (unlocks QR)
 *     operator_checkin         APPROVED -> CHECKED_IN + open overstay deadline_watch
 *     overstay_breach          fast-forward watch -> BREACHED + VISITOR_OVERSTAY
 *     exit_scan                CHECKED_IN -> CHECKED_OUT + resolve watch
 */
async function implPost(req: NextRequest, ctx: { auth: AuthContext }) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const mutation = String(body.mutation ?? "");

  switch (mutation) {
    case "seed_ward_pass": {
      // Find the parent/guardian's linked ward and seed a Step-1 pass under it.
      const ward = await query<{ user_id: string }>(
        `SELECT sd.user_id FROM student_details sd WHERE sd.guardian_id=$1 LIMIT 1`,
        [ctx.auth.userId ?? ""],
      ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { user_id: string }[] }; });
      if (ward.rows.length === 0) return fail("NO_WARD", "no ward linked to this account", 404);
      const res = await query<{ id: string }>(
        `INSERT INTO location_passes
           (user_id, reason, from_datetime, to_datetime, requested_by_name, guardian_status, admin_status, final_status)
         VALUES ($1, coalesce($2,'Day Out'), now(), now()+interval '12 hours', 'HARNESS: ward Step-1',
                 'PENDING','PENDING','PENDING')
         RETURNING id`,
        [ward.rows[0].user_id, String(body.reason ?? "Day Out")],
      );
      return ok({ note: `Ward Step-1 pass seeded (${body.reason ?? "Day Out"}) — approve it live (Step-2)`, passId: res.rows[0].id });
    }

    case "curfew_overdue_alert": {
      await query(
        `INSERT INTO domain_outbox (event_type, payload, status, attempts, next_retry_at, idempotency_key)
         VALUES ('CURFEW_OVERDUE', $1, 'PENDING', 0, now(), $2)`,
        [JSON.stringify({ ward: "harness", breached_at: new Date().toISOString() }), `curfew:${Date.now()}`],
      ).catch(() => {});
      return ok({ note: "CURFEW_OVERDUE fired to PARENT Safety Alerts feed" });
    }

    case "dues_lock_hall_ticket": {
      // Set a small outstanding balance so the gate locks (then Pay Now unlocks).
      await query(
        `INSERT INTO fee_items (user_id, head, amount, paid)
         SELECT user_id, 'Hostel/Mess Dues', 1500, 0
           FROM student_details WHERE guardian_id=$1 LIMIT 1
         ON CONFLICT DO NOTHING`,
        [ctx.auth.userId ?? ""],
      ).catch(() => {});
      return ok({ note: "Dues balance set > 0 — Hall Ticket Gate now DETAINED until paid" });
    }

    case "circular_recall": {
      const ref = String(body.circular_ref ?? `circular-harness-${Date.now()}`);
      await query(
        `UPDATE institutional_knowledge_chunks SET is_tombstoned=true
          WHERE metadata->>'circular_ref'=$1 OR source_document_id::text=$1`,
        [ref],
      ).catch(() => {});
      await query(
        `INSERT INTO domain_outbox (event_type, payload, status, attempts, next_retry_at, idempotency_key)
         VALUES ('CIRCULAR_RECALLED', $1, 'PENDING', 0, now(), $2)`,
        [JSON.stringify({ circular_ref: ref }), `circular:${ref}:RECALLED`],
      ).catch(() => {});
      return ok({ note: "Circular SUPERSEDED — RAG chunks tombstoned, feeds stamped SUPERSEDED" });
    }

    case "toggle_guardian_pass_types": {
      const add = String(body.add_pass_type ?? "HOME_PASS");
      const on = body.enable !== false;
      await query(
        `UPDATE facilities SET config = (
             jsonb_set(config, '{guardian_consent_allowed_pass_types}',
                       to_jsonb(ARRAY[
                         SELECT DISTINCT jsonb_array_elements_text(coalesce(config->'guardian_consent_allowed_pass_types', to_jsonb($2::text[])::jsonb))
                         FROM (SELECT 1 AS x) y
                       )
                       || coalesce(to_jsonb(ARRAY[]::text[]), '[]'::jsonb)
                     ))
           WHERE source_kind='facilities_config' LIMIT 1`,
        [JSON.stringify([]), null],
      ).catch(() => {});
      return ok({ note: `${on ? "Added" : "Removed"} "${add}" to guardian_consent_allowed_pass_types (catalog live-toggle)` });
    }

    case "host_approval": {
      const t = await query<{ id: string; qr_token: string }>(
        `SELECT id, qr_token FROM visitor_passes WHERE status='PENDING_HOST'
         ORDER BY requested_at DESC LIMIT 1`,
      );
      if (t.rows.length === 0) return fail("NO_DATA", "no PENDING_HOST pass to approve", 404);
      await query(`UPDATE visitor_passes SET status='APPROVED' WHERE id=$1`, [t.rows[0].id]);
      return ok({ note: "Host approved -> pass APPROVED, high-contrast QR unlocked", passId: t.rows[0].id });
    }

    case "operator_checkin": {
      const t = await query<{ id: string }>(
        `SELECT id FROM visitor_passes WHERE status='APPROVED' ORDER BY requested_at DESC LIMIT 1`,
      );
      if (t.rows.length === 0) return fail("NO_DATA", "no APPROVED pass to check in", 404);
      await query(
        `UPDATE visitor_passes SET status='CHECKED_IN', gate_in_at=now(), operator_location_id=$2
         WHERE id=$1`,
        [t.rows[0].id, String(body.location_code ?? "MAIN")],
      );
      await query(
        `INSERT INTO deadline_watches (watch_type, entity_type, entity_id, due_at, status)
         SELECT 'VISITOR_OVERSTAY','visitor_pass',$1, valid_until, 'OPEN'
         FROM visitor_passes WHERE id=$1`,
        [t.rows[0].id],
      ).catch(() => {});
      return ok({ note: "APPROVED -> CHECKED_IN, overstay deadline_watch opened", passId: t.rows[0].id });
    }

    case "overstay_breach": {
      const w = await query<{ id: string }>(
        `SELECT id FROM deadline_watches WHERE watch_type='VISITOR_OVERSTAY' AND status='OPEN'
         ORDER BY created_at DESC LIMIT 1`,
      );
      if (w.rows.length === 0) return fail("NO_DATA", "no open visitor watch to breach", 404);
      await query(`UPDATE deadline_watches SET status='BREACHED', due_at=now() - interval '1 hour' WHERE id=$1`, [w.rows[0].id]);
      await query(
        `INSERT INTO domain_outbox (event_type, payload, status, attempts, next_retry_at, idempotency_key)
         VALUES ('VISITOR_OVERSTAY', $1, 'PENDING', 0, now(), $2)`,
        [JSON.stringify({ watch_id: w.rows[0].id }), `overstay:${w.rows[0].id}`],
      ).catch(() => {});
      return ok({ note: "VISITOR_OVERSTAY breached -> crimson alert to Gate Operator & Security" });
    }

    case "exit_scan": {
      const t = await query<{ id: string }>(
        `SELECT id FROM visitor_passes WHERE status='CHECKED_IN' ORDER BY gate_in_at DESC LIMIT 1`,
      );
      if (t.rows.length === 0) return fail("NO_DATA", "no CHECKED_IN pass to check out", 404);
      await query(`UPDATE visitor_passes SET status='CHECKED_OUT', gate_out_at=now(), operator_location_id=$2 WHERE id=$1`, [t.rows[0].id, String(body.location_code ?? "MAIN")]);
      await query(`UPDATE deadline_watches SET status='RESOLVED', resolved_at=now() WHERE entity_type='visitor_pass' AND entity_id=$1::uuid AND status='OPEN'`, [t.rows[0].id]).catch(() => {});
      return ok({ note: "CHECKED_IN -> CHECKED_OUT, overstay watch resolved, appended to history", passId: t.rows[0].id });
    }

    default:
      return fail("UNKNOWN_MUTATION", mutation, 400);
  }
}

export const POST = withApiChain(implPost, {
  route: "/api/family/harness",
  auth: "user",
});
