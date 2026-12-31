import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import {
  createHandoverChallenge,
  completeHandover,
  supervisorOverride,
} from "@/server/services/shifts/handover";

import type { Role } from "@/lib/roles";
import { log } from "@/lib/log";
const HANDOVER_ROLES: Role[] = ["supervisor", "principal", "admin", "sysadmin"];

/**
 * /api/supervisor/shift/handover
 *
 * GET  — handover event trail (both-party confirmations, method, overrides).
 * POST — action dispatch:
 *   { action: "create_challenge", post_id, to_operator_id?, shift_id? }
 *       outgoing worker generates a short-lived QR challenge.
 *   { action: "complete", token, incoming_operator_id,
 *       outgoing_confirmed_at, incoming_confirmed_at }
 *       atomic two-person transfer (operator or supervisor-authorized).
 *   { action: "supervisor_override", post_id, outgoing_operator_id,
 *       incoming_operator_id, reason }
 *       emergency transfer — distinct audit marker.
 */
async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  const { rows } = await query(
    `SELECT e.id::text, e.post_id::text, e.method,
            e.outgoing_confirmed_at::text, e.incoming_confirmed_at::text,
            e.completed_at::text, e.supervisor_id::text, e.override_reason, e.notes,
            u1.name AS outgoing_name, u2.name AS incoming_name,
            sp.code AS post_code, sp.name AS post_name
       FROM public.shift_handover_events e
       LEFT JOIN public.users u1 ON u1.id = e.outgoing_operator_id
       LEFT JOIN public.users u2 ON u2.id = e.incoming_operator_id
       LEFT JOIN public.security_posts sp ON sp.id = e.post_id
      ORDER BY e.completed_at DESC NULLS LAST
      LIMIT 100`
  ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); });
  return ok({ handovers: rows });
}

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const b = await req.json().catch(() => null);
  const action = String(b?.action ?? "");

  if (action === "create_challenge") {
    const postId = String(b?.post_id ?? "").trim();
    if (!postId) return fail("INVALID_INPUT", "post_id is required", 400);
    const res = await createHandoverChallenge(auth, {
      postId,
      toOperatorId: b?.to_operator_id ? String(b.to_operator_id) : undefined,
      shiftId: b?.shift_id ? String(b.shift_id) : undefined,
    });
    if (!res)
      return fail(
        "NOT_POST_HOLDER",
        "You do not hold an active duty session on this post",
        403
      );
    return ok({ ...res, ttlSeconds: 300 }, 201);
  }

  if (action === "complete") {
    const token = String(b?.token ?? "").trim();
    const incomingOperatorId = String(b?.incoming_operator_id ?? auth.userId).trim();
    const outgoingConfirmedAt = String(b?.outgoing_confirmed_at ?? new Date().toISOString());
    const incomingConfirmedAt = String(b?.incoming_confirmed_at ?? new Date().toISOString());
    if (!token) return fail("INVALID_INPUT", "token is required", 400);
    const res = await completeHandover(
      auth,
      {
        token,
        incomingOperatorId,
        outgoingConfirmedAt,
        incomingConfirmedAt,
      }
    );
    if (!res.ok) return fail(res.error ?? "TRANSFER_FAILED", "Handover transfer failed", 409);
    return ok({ handoverId: res.handoverId, method: res.method });
  }

  if (action === "supervisor_override") {
    const postId = String(b?.post_id ?? "").trim();
    const outgoingOperatorId = String(b?.outgoing_operator_id ?? "").trim();
    const incomingOperatorId = String(b?.incoming_operator_id ?? "").trim();
    const reason = String(b?.reason ?? "").trim();
    if (!postId || !outgoingOperatorId || !incomingOperatorId)
      return fail("INVALID_INPUT", "post_id, outgoing and incoming operator ids are required", 400);
    const res = await supervisorOverride(auth, {
      postId,
      outgoingOperatorId,
      incomingOperatorId,
      reason,
    });
    if (!res.ok) return fail(res.error ?? "OVERRIDE_FAILED", "Supervisor override failed", 409);
    return ok({ handoverId: res.handoverId }, 201);
  }

  return fail("UNKNOWN_ACTION", "action must be create_challenge, complete, or supervisor_override", 400);
}

export const GET = withAuthorization(handleGet, { requiredRole: HANDOVER_ROLES });
export const POST = withMutationGuard(handlePost, { requiredRole: HANDOVER_ROLES });
