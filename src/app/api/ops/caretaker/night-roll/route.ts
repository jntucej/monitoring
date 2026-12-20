import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";

/**
 * POST /api/ops/caretaker/night-roll
 * Submits the block's nightly occupancy roll. Dedup via processed_events
 * {{block}}:{{date}}:NIGHT_ROLL. Any resident without an approved pass who is
 * marked absent -> UNEXPLAINED_ABSENCE_FLAGGED to DEPUTY_WARDEN.
 */
async function implPost(
  req: NextRequest,
  ctx: { auth: AuthContext },
) {
  const body = (await req.json().catch(() => ({}))) as {
    block?: string;
    roll_date?: string;
    present_roll?: { student_id: string; present: boolean }[];
  };
  const block = body.block ?? "BOYS_HOSTEL";
  const rollDate = body.roll_date ?? new Date().toISOString().slice(0, 10);
  const presentRoll = Array.isArray(body.present_roll) ? body.present_roll : [];

  const idempotencyKey = `${block}:${rollDate}:NIGHT_ROLL`;
  const dedup = await query<{ k: string }>(
    `SELECT idempotency_key AS k FROM processed_events WHERE idempotency_key=$1`,
    [idempotencyKey],
  );
  if (dedup.rows.length > 0) {
    return ok({ duplicate: true, note: "DUPLICATE_IGNORED — night roll already submitted for this block+date" });
  }

  // Cross-reference absentees against location_passes (approved outing).
  const absent = presentRoll.filter((p) => !p.present).map((p) => p.student_id);
  let unexplained = 0;
  for (const sid of absent) {
    const pass = await query<{ s: string }>(
      `SELECT guardian_status AS s FROM location_passes
        WHERE student_id=$1::uuid AND admin_status='APPROVED'
          AND guardian_status IN ('APPROVED','APPROVED_PARENT')
          AND expires_at > now()
        LIMIT 1`,
      [sid],
    ).catch(() => ({ rows: [] as { s: string }[] }));
    if (pass.rows.length === 0) unexplained++;
  }

  await query(
    `INSERT INTO processed_events (idempotency_key, source, event_type, entity_ref)
     VALUES ($1,'caretaker','NIGHT_ROLL_SUBMITTED',$2)
     ON CONFLICT (idempotency_key) DO NOTHING`,
    [idempotencyKey, `${block}:${rollDate}`],
  );

  let flagged = false;
  if (unexplained > 0) {
    flagged = true;
    await query(
      `INSERT INTO domain_outbox (event_type, payload, status, attempts, next_retry_at, idempotency_key)
       VALUES ('UNEXPLAINED_ABSENCE_FLAGGED', $1, 'PENDING', 0, now(), $2)`,
      [
        JSON.stringify({
          block,
          roll_date: rollDate,
          unexplained_count: unexplained,
          absentees: absent,
          routed_to: "deputy_warden",
        }),
        idempotencyKey + ":FLAG",
      ],
    ).catch(() => {});
  }

  return ok({
    duplicate: false,
    submitted: true,
    presentCount: presentRoll.filter((p) => p.present).length,
    absentCount: absent.length,
    unexplainedAbsentCount: unexplained,
    unexplainedFlagged: flagged,
    note: flagged
      ? `UNEXPLAINED_ABSENCE_FLAGGED dispatched to Deputy Warden (${unexplained} resident(s))`
      : "Night roll submitted; all absentees on approved pass.",
  });
}

export const POST = withApiChain(implPost, {
  route: "/api/ops/caretaker/night-roll",
  auth: "user",
});
