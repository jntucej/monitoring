import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { publishNotification } from "@/lib/notifications/bus";
import type { Role } from "@/lib/roles";
import { log } from "@/lib/log";

const ROLES: Role[] = ["supervisor", "principal", "admin", "sysadmin"];

/**
 * GET /api/supervisor/assistance — open assistance requests + eligible
 * workers for dispatch (Part 8).
 * POST /api/supervisor/assistance — supervisor assignment / acknowledgment /
 * escalation. The nearest worker is never assumed authorized: eligibility is
 * role + duty-status + active-account checked server-side.
 */

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  const [requests, eligible] = await Promise.all([
    query<{
      id: string;
      requester_id: string;
      requester_name: string | null;
      latitude: number;
      longitude: number;
      radius_m: number;
      assigned_guard_id: string | null;
      assigned_guard_name: string | null;
      status: string;
      created_at: string;
    }>(
      `SELECT r.id::text, r.requester_id::text, u.name AS requester_name,
              r.latitude::float8, r.longitude::float8, r.radius_m,
              r.assigned_guard_id::text, g.name AS assigned_guard_name,
              r.status, r.created_at::text
         FROM public.security_presence_requests r
         LEFT JOIN public.users u ON u.id = r.requester_id
         LEFT JOIN public.users g ON g.id = r.assigned_guard_id
        WHERE r.status IN ('open','assigned','en_route')
          AND r.created_at > NOW() - INTERVAL '24 hours'
        ORDER BY r.created_at DESC LIMIT 100`
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); }),
    query<{ id: string; name: string; role: string; location_name: string | null }>(
      `SELECT u.id::text, u.name, u.role, g.name AS location_name
         FROM public.users u
         LEFT JOIN public.locations g ON g.id = u.location_id
        WHERE u.status = 'ACTIVE'
          AND u.role IN ('operator','supervisor','worker','staff','caretaker','deputy_warden','hostel_manager')
        ORDER BY u.role, u.name ASC LIMIT 200`
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return ({ rows: [] as any[] }); }),
  ]);

  return ok({
    requests: requests.rows,
    eligibleWorkers: eligible.rows,
  });
}

async function handlePost(req: NextRequest, { auth }: { auth: AuthContext }) {
  const b = await req.json().catch(() => null);
  const requestId = String(b?.requestId ?? "").trim();
  const action = String(b?.action ?? "");
  const workerId = b?.workerId ? String(b.workerId) : auth.userId;

  if (!requestId) return fail("INVALID_INPUT", "requestId is required", 400);

  // Verify the request exists + status.
  const reqRes = await query<{ id: string; status: string; requester_id: string }>(
    `SELECT id, status, requester_id FROM public.security_presence_requests WHERE id = $1::uuid`,
    [requestId]
  );
  const request = reqRes.rows[0];
  if (!request) return fail("NOT_FOUND", "Assistance request not found", 404);

  let statusUpdate: string | null = null;

  if (action === "assign" || action === "accept") {
    // Eligibility: the worker must be ACTIVE + duty role (server decides).
    const elig = await query<{ status: string; role: string }>(
      `SELECT status, role FROM public.users WHERE id = $1::uuid`,
      [workerId]
    );
    if (
      !elig.rows[0] ||
      elig.rows[0].status !== "ACTIVE" ||
      !["operator", "supervisor", "worker", "staff", "caretaker", "deputy_warden", "hostel_manager"].includes(
        elig.rows[0].role
      )
    ) {
      return fail("WORKER_NOT_ELIGIBLE", "Designated worker is not eligible for duty dispatch", 403);
    }
    statusUpdate = "assigned";
  } else if (action === "en_route") {
    statusUpdate = "en_route";
  } else if (action === "arrived") {
    statusUpdate = "arrived";
  } else if (action === "resolve") {
    statusUpdate = "resolved";
  } else if (action === "escalate") {
    // Keep the request open but flag it for supervisor/principal follow-up.
    statusUpdate = "open";
  } else {
    return fail("UNKNOWN_ACTION", "action must be assign|en_route|arrived|resolve|escalate", 400);
  }

  const now = new Date().toISOString();
  const { rows } = await query<{ id: string; status: string }>(
    `UPDATE public.security_presence_requests
        SET assigned_guard_id = CASE WHEN $2::uuid IS NULL THEN assigned_guard_id ELSE $2::uuid END,
            status = $3,
            resolved_at = CASE WHEN $3 = 'resolved' THEN NOW() ELSE resolved_at END
      WHERE id = $1::uuid
        AND ( $3 = 'resolved' OR status IN ('open','assigned','en_route','arrived') )
      RETURNING id, status`,
    [requestId, action === "assign" || action === "accept" ? workerId : null, statusUpdate]
  );

  if (!rows[0]) return fail("CONFLICT", "Request state changed — refresh and retry", 409);

  // Notify: assign → the worker; escalate → the supervisor/principal queue.
  await publishNotification({
    eventType:
      action === "escalate" ? "security.assistance.escalated" : `security.assistance.${action}`,
    actorId: auth.userId,
    actorRole: auth.role,
    scope:
      action === "assign" || action === "accept"
        ? `user:${workerId}`
        : action === "escalate"
          ? "role:supervisor"
          : `user:${request.requester_id}`,
    title:
      action === "escalate"
        ? "Assistance request escalated"
        : `Assistance request ${statusUpdate}`,
    message: `Request ${requestId} is now ${statusUpdate}.`,
    payload: {
      request_id: requestId,
      action,
      status: statusUpdate,
      worker_id: workerId,
      at: now,
    },
    priority: action === "escalate" ? "urgent" : "high",
    channels: ["in_app"],
  }).catch(() => {});

  return ok({ ok: true, status: statusUpdate });
}

export const GET = withAuthorization(handleGet, { requiredRole: ROLES });
export const POST = withMutationGuard(handlePost, { requiredRole: ROLES });
