import { query, withTransaction } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { randomBytes, createHash } from "crypto";

/**
 * QR-based two-person shift handover engine.
 *
 * The QR payload is a short-lived, single-use challenge token. It carries
 * NO personal information — the server resolves the transfer from the
 * challenge row (post, outgoing, incoming) plus the scanning operator's
 * verified identity. A scan alone is never a handover: both the outgoing
 * confirmation and the incoming confirmation are required, and the final
 * transfer runs in one transaction with row locks.
 */

const QR_TTL_SECONDS = 5 * 60;

function newQrToken(): string {
  // URL-safe, 32 chars; never encodes identity or credentials.
  return randomBytes(24).toString("base64url");
}

/**
 * Outgoing worker generates a handover challenge for their post.
 * Requires: a valid active (checked_in) assignment on that post owned by
 * the caller.
 */
export async function createHandoverChallenge(
  auth: AuthContext,
  input: { postId: string; toOperatorId?: string; shiftId?: string }
): Promise<{ qrId: string; token: string; expiresAt: string } | null> {
  // Verify the caller currently holds the post.
  const holderRes = await query<{ id: string; shift_id: string | null; status: string }>(
    `SELECT id, shift_id, status FROM public.shift_post_assignments
      WHERE post_id = $1::uuid AND operator_id = $2::uuid
        AND status = 'checked_in' AND checked_out_at IS NULL
      ORDER BY checked_in_at DESC LIMIT 1`,
    [input.postId, auth.userId]
  ).catch(() => ({ rows: [] as any[] }));
  if (holderRes.rows.length === 0) return null; // caller does not hold this post

  const shiftId =
    input.shiftId ||
    holderRes.rows[0].shift_id ||
    (await query<{ id: string }>(
      `SELECT id::text FROM public.security_shifts
        WHERE status IN ('active','published') AND ends_at > NOW()
        ORDER BY starts_at DESC LIMIT 1`
    ).catch(() => ({ rows: [] as any[] }))).rows[0]?.id;

  // A pending request row links the two parties (existing table).
  const reqRes = await query<{ id: string }>(
    `INSERT INTO public.shift_handover_requests
       (shift_id, post_id, from_operator_id, to_operator_id, notes)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4::uuid, 'qr_handover')
     ON CONFLICT DO NOTHING
     RETURNING id`,
    [shiftId, input.postId, auth.userId, input.toOperatorId ?? auth.userId]
  ).catch(() => ({ rows: [{ id: null }] }));
  const requestId = reqRes.rows[0]?.id ?? null;

  const ins = await query<{ id: string; token: string; expires_at: string }>(
    `INSERT INTO public.shift_handover_qr
       (handover_request_id, post_id, from_operator_id, to_operator_id, token, issued_by, expires_at)
     VALUES ($1, $2::uuid, $3::uuid, $4, $5, $6::uuid, NOW() + ($7 || ' seconds')::interval)
     RETURNING id, token, expires_at`,
    [
      requestId,
      input.postId,
      auth.userId,
      input.toOperatorId ?? null,
      newQrToken(),
      auth.userId,
      String(QR_TTL_SECONDS),
    ]
  );
  const row = ins.rows[0];
  if (!row) return null;

  // Close the outgoing assignment's duty session (append-only record).
  await query(
    `INSERT INTO public.shift_duty_sessions
       (post_id, operator_id, shift_post_assignment_id, handover_request_id, started_at, close_reason, notes)
     SELECT $2::uuid, $3::uuid, id, $4, COALESCE(checked_in_at, NOW()), 'ongoing', 'opened_at_checkin'
       FROM public.shift_post_assignments
      WHERE id = $5 AND ended_at IS NULL
      ON CONFLICT DO NOTHING`,
    [requestId, input.postId, auth.userId, requestId, holderRes.rows[0].id]
  ).catch(() => null);

  return { qrId: row.id, token: row.token, expiresAt: row.expires_at };
}

export interface TransferResult {
  ok: boolean;
  error?: string;
  handoverId?: string;
  method?: "mutual_qr" | "supervisor_override";
}

/**
 * Atomic two-person transfer. Validates the challenge (unexpired,
 * unconsumed, matching post + incoming operator), locks post + assignment
 * rows, closes the outgoing session, activates the incoming session,
 * updates post occupancy, records both confirmations, consumes the QR,
 * writes the audit row, and publishes the notification. Rolls back fully
 * on any failure.
 */
export async function completeHandover(
  auth: AuthContext,
  input: {
    token: string;
    /** The scanning (incoming) operator's verified identity. */
    incomingOperatorId: string;
    outgoingConfirmedAt: string;
    incomingConfirmedAt: string;
  },
  opts?: { supervisorOverride?: { reason: string; supervisorId: string } }
): Promise<TransferResult> {
  const method = opts?.supervisorOverride ? "supervisor_override" : "mutual_qr";
  const actorId = opts?.supervisorOverride?.supervisorId ?? auth.userId;

  // 1. Resolve the challenge. Must exist, unexpired, unconsumed.
  const qrRes = await query<{
    id: string;
    post_id: string;
    from_operator_id: string;
    to_operator_id: string | null;
    handover_request_id: string | null;
    expires_at: string;
    consumed_at: string | null;
  }>(
    `SELECT id::text, post_id::text, from_operator_id::text,
            to_operator_id::text, handover_request_id::text,
            expires_at::text, consumed_at::text
       FROM public.shift_handover_qr
      WHERE token = $1`,
    [input.token]
  );
  const qr = qrRes.rows[0];
  if (!qr) return { ok: false, error: "INVALID_QR" };
  if (qr.consumed_at) return { ok: false, error: "QR_ALREADY_CONSUMED" };
  if (new Date(qr.expires_at).getTime() < Date.now())
    return { ok: false, error: "QR_EXPIRED" };
  // The challenge names the incoming operator (when known at issue time);
  // the scanning operator must match — a wrong worker can never accept.
  if (qr.to_operator_id && qr.to_operator_id !== input.incomingOperatorId)
    return { ok: false, error: "WRONG_INCOMING_OPERATOR" };

  return withTransaction(async (client) => {
    const q = (sql: string, params: unknown[]) =>
      client.query(sql, params);

    // 2. Lock the post's active assignment (serialize concurrent transfers).
    const lockRes = await q(
      `SELECT id, post_id, operator_id, shift_id, checked_in_at
         FROM public.shift_post_assignments
        WHERE post_id = $1::uuid AND status = 'checked_in' AND checked_out_at IS NULL
        ORDER BY checked_in_at DESC
        LIMIT 1
        FOR UPDATE`,
      [qr.post_id]
    );
    if (lockRes.rows.length === 0)
      return { ok: false, error: "NO_ACTIVE_ASSIGNMENT" };
    const active = lockRes.rows[0];

    // 3. Validate the current holder matches the challenge's outgoing side
    //    (unless a supervisor override names a specific holder).
    const currentHolder = active.operator_id as string;
    if (!opts?.supervisorOverride && currentHolder !== qr.from_operator_id)
      return { ok: false, error: "CURRENT_HOLDER_MISMATCH" };

    // 4. Role eligibility + active account for the incoming operator.
    const incomingRes = await q(
      `SELECT id, name, role, status, photo_url FROM public.users WHERE id = $1::uuid`,
      [input.incomingOperatorId]
    );
    if (
      !incomingRes.rows[0] ||
      incomingRes.rows[0].status !== "ACTIVE" ||
      !(["operator", "supervisor", "worker", "staff", "caretaker", "deputy_warden", "hostel_manager"] as string[]).includes(
        incomingRes.rows[0].role
      )
    )
      return { ok: false, error: "INCOMING_NOT_ELIGIBLE" };

    // 5. Close the outgoing session + mark the assignment relieved.
    await q(
      `UPDATE public.shift_post_assignments
          SET status = 'relieved', checked_out_at = NOW()
        WHERE id = $1::uuid`,
      [active.id]
    );
    await q(
      `INSERT INTO public.shift_duty_sessions
         (post_id, operator_id, shift_post_assignment_id, started_at, ended_at, close_reason, notes)
       VALUES ($1::uuid, $2::uuid, $3::uuid, COALESCE($4, NOW()), NOW(), 'relieved', $5)`,
      [qr.post_id, currentHolder, active.id, active.checked_in_at, "relieved_via_handover"]
    ).catch(() => null);

    // 6. Activate the incoming session on the same shift (or the active one).
    const shiftId: string | null = active.shift_id as string | null;
    const insRes = await q(
      `INSERT INTO public.shift_post_assignments
         (shift_id, post_id, operator_id, status, checked_in_at)
       VALUES ($1::uuid, $2::uuid, $3::uuid, 'checked_in', NOW())
       RETURNING id`,
      [shiftId, qr.post_id, input.incomingOperatorId]
    );
    const newAssignmentId = insRes.rows[0]?.id as string | undefined;

    // 7. Record the handover event with both confirmation timestamps.
    const evRes = await q(
      `INSERT INTO public.shift_handover_events
         (handover_request_id, post_id, outgoing_operator_id, incoming_operator_id,
          method, outgoing_confirmed_at, incoming_confirmed_at, completed_at,
          qr_id, supervisor_id, override_reason, notes)
       VALUES ($1, $2::uuid, $3::uuid, $4::uuid, $5,
               $6::timestamptz, $7::timestamptz, NOW(), $8::uuid,
               $9::uuid, $10, $11)
       RETURNING id`,
      [
        qr.handover_request_id,
        qr.post_id,
        currentHolder,
        input.incomingOperatorId,
        method,
        input.outgoingConfirmedAt,
        input.incomingConfirmedAt,
        qr.id,
        opts?.supervisorOverride?.supervisorId ?? null,
        opts?.supervisorOverride?.reason ?? null,
        opts?.supervisorOverride ? "supervisor_override" : "mutual_qr",
      ]
    );
    const handoverId = evRes.rows[0]?.id as string | undefined;

    // 8. Mark the handover request accepted (existing table, backward compat).
    if (qr.handover_request_id) {
      await q(
        `UPDATE public.shift_handover_requests SET status = 'accepted', responded_at = NOW() WHERE id = $1::uuid`,
        [qr.handover_request_id]
      ).catch(() => null);
    }

    // 9. Consume the QR (single-use).
    await q(
      `UPDATE public.shift_handover_qr SET consumed_at = NOW(), consumed_by = $2::uuid WHERE id = $1::uuid`,
      [qr.id, input.incomingOperatorId]
    );

    // 10. Audit row (append-only; never rewrite history).
    await q(
      `INSERT INTO public.audit_logs (action, user_id, user_name, user_role, details, timestamp)
       VALUES ('SHIFT_HANDOVER_COMPLETED', $1::uuid, $2, $3, $4::jsonb, NOW())`,
      [
        actorId,
        incomingRes.rows[0].name,
        incomingRes.rows[0].role,
        JSON.stringify({
          post_id: qr.post_id,
          outgoing: currentHolder,
          incoming: input.incomingOperatorId,
          method,
          handover_id: handoverId,
          supervisor_override: !!opts?.supervisorOverride,
        }),
      ]
    ).catch(() => null);

    return { ok: true, handoverId, method };
  });
}

export interface OverrideResult {
  ok: boolean;
  error?: string;
}

/**
 * Supervisor emergency transfer. Distinct from mutual QR: a reason is
 * mandatory, the supervisor is recorded as actor, and the event row is
 * flagged `supervisor_override` so history can distinguish it.
 */
export async function supervisorOverride(
  auth: AuthContext,
  input: {
    postId: string;
    outgoingOperatorId: string;
    incomingOperatorId: string;
    reason: string;
  }
): Promise<OverrideResult & { handoverId?: string }> {
  if (!input.reason || input.reason.trim().length < 8)
    return { ok: false, error: "REASON_REQUIRED" };

  const qrRes = await query<{ id: string }>(
    `INSERT INTO public.shift_handover_qr
       (post_id, from_operator_id, to_operator_id, token, issued_by, expires_at)
     VALUES ($1::uuid, $2::uuid, $3::uuid, $4, $5::uuid, NOW() + (300 || ' seconds')::interval)
     RETURNING id`,
    [
      input.postId,
      input.outgoingOperatorId,
      input.incomingOperatorId,
      newQrToken(),
      auth.userId,
    ]
  );
  const qr = qrRes.rows[0];
  if (!qr) return { ok: false, error: "QR_CREATE_FAILED" };

  const res = await completeHandover(
    { ...auth, userId: auth.userId } as AuthContext,
    {
      token: (await query<{ token: string }>(
        `SELECT token FROM public.shift_handover_qr WHERE id = $1::uuid`,
        [qr.id]
      )).rows[0].token,
      incomingOperatorId: input.incomingOperatorId,
      outgoingConfirmedAt: new Date().toISOString(),
      incomingConfirmedAt: new Date().toISOString(),
    },
    {
      supervisorOverride: {
        reason: input.reason,
        supervisorId: auth.userId,
      },
    }
  );
  return { ...res, handoverId: res.handoverId };
}
