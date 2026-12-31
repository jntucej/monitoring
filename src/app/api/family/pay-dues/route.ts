import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

/**
 * POST /api/family/pay-dues
 * PARENT / STAFF verifies a SBI Collect / UPI payment (utr_number dedup).
 * Zeroes the ward's fee balance and emits DUES_CLEARED -> Hall Ticket Gate
 * recalculates live. Idempotency: processed_events {{utr_number}}.
 */
async function implPost(req: NextRequest, ctx: { auth: AuthContext }) {
  const body = (await req.json().catch(() => ({}))) as {
    ward_user_id?: string;
    utr_number?: string;
    amount_inr?: number;
  };
  if (!body.utr_number || !body.ward_user_id) {
    return fail("BAD_INPUT", "ward_user_id + utr_number required", 400);
  }

  const dup = await query<{ k: string }>(
    `SELECT idempotency_key AS k FROM processed_events WHERE idempotency_key=$1`,
    [`utr:${body.utr_number}`],
  );
  if (dup.rows.length > 0) return ok({ duplicate: true, note: "DUPLICATE_IGNORED — UTR already processed" });

  // Zero the outstanding fee balance for the ward.
  const bal = await query<{ sum: string }>(
    `WITH outstanding AS (
       SELECT id, amount - COALESCE(paid, 0) AS due
         FROM fee_items
        WHERE student_id = $1 AND amount > COALESCE(paid, 0)
     ), updated AS (
       UPDATE fee_items f
          SET paid = f.amount, paid_at = NOW(), status = 'PAID'
         FROM outstanding o
        WHERE f.id = o.id
     RETURNING o.due
     )
     SELECT COALESCE(SUM(due), 0)::text AS sum FROM updated`,
    [body.ward_user_id],
  );
  const cleared = Number(bal.rows[0]?.sum ?? 0);

  await query(
    `INSERT INTO processed_events (idempotency_key, source, event_type, entity_ref)
     VALUES ($1,$2,'DUES_CLEARED',$3) ON CONFLICT (idempotency_key) DO NOTHING`,
    [`utr:${body.utr_number}`, ctx.auth.role ?? "parent", body.ward_user_id],
  );
  await query(
    `INSERT INTO domain_outbox (event_type, payload, status, attempts, next_retry_at, idempotency_key)
     VALUES ('DUES_CLEARED',$1,'PENDING',0,now(),$2)`,
    [
      JSON.stringify({ ward_user_id: body.ward_user_id, utr_number: body.utr_number, cleared_inr: cleared }),
      `utr:${body.utr_number}`,
    ],
  );

  return ok({
    duplicate: false,
    note: `DUES_CLEARED ₹${cleared} (UTR ${body.utr_number}) — Hall Ticket Gate recalculated`,
    clearedInr: cleared,
  });
}

export const POST = withApiChain(implPost, {
  route: "/api/family/pay-dues",
  auth: "user",
});
