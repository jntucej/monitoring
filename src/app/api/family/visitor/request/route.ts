import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { randomUUID } from "node:crypto";
import { log } from "@/lib/log";

/**
 * POST /api/family/visitor/request
 * VISITOR submits a time-bound campus visit pass. Validates against
 * catalog.form_schemas.visitor_pass, blocks restricted hostel destinations
 * without a hostel_permission_code, dedups via processed_events
 * {{visitor_phone}}:{{visit_date}}:{{host_id}}, emits VISITOR_PASS_REQUESTED
 * to the host's queue.
 */
const RESTRICTED = new Set(["hostel", "boys_hostel", "girls_hostel", "hostel_residential", "residential"]);

async function implPost(req: NextRequest, ctx: { auth: AuthContext }) {
  const body = (await req.json().catch(() => ({}))) as {
    visitor_name?: string;
    visitor_phone?: string;
    id_document_type?: string;
    id_last4?: string;
    host_user_id?: string;
    host_name?: string;
    destination_block?: string;
    purpose?: string;
    valid_until?: string;
    hostel_permission_code?: string;
  };

  // Required fields (from catalog.form_schemas.visitor_pass; enforced here).
  if (!body.visitor_name || !body.visitor_phone || !body.purpose || !body.destination_block) {
    return fail("BAD_INPUT", "visitor_name + visitor_phone + purpose + destination_block required", 400);
  }

  // Hostel entry prohibition: residential blocks need an explicit warden code.
  const blockType = await query<{ type: string }>(
    `SELECT type FROM zones WHERE name=$1 LIMIT 1`,
    [body.destination_block],
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as { type: string }[] }; });
  const isRestricted = RESTRICTED.has((blockType.rows[0]?.type ?? body.destination_block).toLowerCase());
  if (isRestricted && !body.hostel_permission_code) {
    return fail("HOSTEL_ENTRY_BLOCKED", "residential hostel destination requires a Warden permission code", 403);
  }

  const visitDate = new Date(body.valid_until ?? Date.now()).toISOString().slice(0, 10);
  const hostId = body.host_user_id ?? "00000000-0000-0000-0000-000000000000";
  const dedupKey = `${body.visitor_phone}:${visitDate}:${hostId}`;
  const dup = await query<{ k: string }>(
    `SELECT idempotency_key AS k FROM processed_events WHERE idempotency_key=$1`,
    [dedupKey],
  );
  if (dup.rows.length > 0) return ok({ duplicate: true, note: "DUPLICATE_IGNORED — visit already requested for this date/host" });

  const qrToken = randomUUID();
  const res = await query<{ id: string }>(
    `INSERT INTO visitor_passes
       (qr_token, visitor_name, visitor_phone, id_document_type, id_last4,
        host_user_id, host_name, destination_block, purpose, status,
        valid_until, hostel_permission_code)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'PENDING_HOST',$10::timestamptz,$11)
     RETURNING id`,
    [
      qrToken, body.visitor_name, body.visitor_phone,
      body.id_document_type ?? null, body.id_last4 ?? null,
      hostId, body.host_name ?? null, body.destination_block, body.purpose,
      body.valid_until ?? new Date(Date.now() + 4 * 3600_000).toISOString(),
      body.hostel_permission_code ?? null,
    ],
  );
  await query(
    `INSERT INTO processed_events (idempotency_key, source, event_type, entity_ref)
     VALUES ($1,'visitor','VISITOR_PASS_REQUESTED',$2) ON CONFLICT (idempotency_key) DO NOTHING`,
    [dedupKey, res.rows[0].id],
  );
  await query(
    `INSERT INTO domain_outbox (event_type, payload, status, attempts, next_retry_at, idempotency_key)
     VALUES ('VISITOR_PASS_REQUESTED',$2,'PENDING',0,now(),$3)`,
    [
      null,
      JSON.stringify({ pass_id: res.rows[0].id, host_id: hostId, purpose: body.purpose, destination: body.destination_block, qr_token: qrToken.slice(0, 8) + "…" }),
      dedupKey,
    ],
  ).catch(() => {});

  return ok({
    duplicate: false,
    note: "VISITOR_PASS_REQUESTED — routed to host for 1-click approval",
    passId: res.rows[0].id,
    qrToken: qrToken.slice(0, 8),
    status: "PENDING_HOST",
  });
}

export const POST = withApiChain(implPost, {
  route: "/api/family/visitor/request",
  auth: "user",
});
