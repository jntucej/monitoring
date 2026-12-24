// GET /api/conduct/events?userId=X&limit=50
// Returns the user's conduct event ledger.
// Auth: admin, sysadmin, or the user themselves.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { withAuthorization } from "@/middleware/authorization";
import { withRateLimit } from "@/lib/rate-limit";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { addAudit } from "@/lib/db";
import type { AuthContext } from "@/lib/authContext";

async function implGet(req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;
  const url = new URL(req.url);
  const targetUserId = url.searchParams.get("userId");
  const limit = Math.min(Number(url.searchParams.get("limit") ?? "50"), 200);

  // Self-service: user can view their own events; admin/sysadmin can view anyone.
  const isAdmin = ["admin", "sysadmin"].includes(auth.role);
  if (!targetUserId || (!isAdmin && targetUserId !== auth.userId)) {
    return fail("FORBIDDEN", "Can only view your own conduct events", 403);
  }

  const { rows } = await query<{
    id: string;
    event_type: string;
    severity: string;
    domain: string;
    description: string;
    created_at: string;
    reversed: boolean;
    reversal_reason: string | null;
  }>(
    `SELECT id, event_type, severity, domain, description,
            created_at, reversed, reversal_reason
       FROM public.conduct_events
      WHERE user_id = $1
      ORDER BY created_at DESC
      LIMIT $2`,
    [targetUserId, limit]
  );

  return ok(rows.map((r) => ({
    id: r.id,
    eventType: r.event_type,
    severity: r.severity,
    domain: r.domain,
    description: r.description,
    recordedAt: r.created_at,
    reversed: r.reversed,
    reversalReason: r.reversal_reason ?? undefined,
  })));
}

export const GET = withApiChain(implGet, {
  route: "/api/conduct/events",
  auth: "user",
  requiredRole: ["student", "guardian", "parent", "admin", "sysadmin", "principal", "deputy_warden", "hostel_manager"],
  rateLimit: { keyPrefix: "conduct-events", maxRequests: 30, windowMs: 60_000 },
});

// POST /api/conduct/events — record a conduct event (e.g. a late_return
// with a warden note). Previously the approver UI POSTed to a
// /api/permissions/<id>/late-return route that does not exist and toasted
// success anyway; this is the real write path.
const RECORD_ROLES = new Set([
  "warden", "deputy_warden", "hostel_manager", "principal", "admin", "sysadmin",
]);
const EVENT_TYPES = new Set([
  "late_return", "curfew_breach", "quota_abuse", "false_dispute",
  "doc_fraud", "repeated_complaint_subject", "manual",
]);
const SEVERITIES = new Set(["minor", "major", "critical"]);

async function implPost(req: NextRequest, ctx: { auth: AuthContext }) {
  const { auth } = ctx;
  if (!RECORD_ROLES.has(auth.role)) return fail("FORBIDDEN", "Not allowed", 403);

  const b = await req.json().catch(() => null);
  const userId = b?.userId ? String(b.userId) : "";
  const eventType = b?.eventType ? String(b.eventType) : "";
  const severity = b?.severity ? String(b.severity) : "minor";
  const description = b?.description ? String(b.description).slice(0, 500) : "";
  const ticketId = b?.ticketId ? String(b.ticketId) : null;
  const domain = b?.domain ? String(b.domain) : "hostel";

  if (!/^[0-9a-f-]{36}$/i.test(userId)) return fail("VALIDATION_ERROR", "userId (uuid) required", 400);
  if (!EVENT_TYPES.has(eventType)) return fail("VALIDATION_ERROR", "unknown eventType", 400);
  if (!SEVERITIES.has(severity)) return fail("VALIDATION_ERROR", "unknown severity", 400);

  const { rows } = await query<{ id: string }>(
    `INSERT INTO public.conduct_events
       (user_id, event_type, severity, domain, description, ticket_id, recorded_by)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id`,
    [
      userId,
      eventType,
      severity,
      domain,
      description,
      ticketId && /^[0-9a-f-]{36}$/i.test(ticketId) ? ticketId : null,
      auth.userId,
    ],
  );

  // Also write a durable audit row so the note is traceable independently.
  await addAudit({
    action: "CONDUCT_EVENT_RECORDED",
    userId: auth.userId,
    role: auth.role,
    details: { targetUserId: userId, eventType, severity, ticketId, note: description },
  });

  return ok({ id: rows[0]?.id }, 201);
}

export const POST = withApiChain(implPost, {
  route: "/api/conduct/events",
  auth: "user",
  csrf: true,
  rateLimit: { keyPrefix: "conduct-events-create", maxRequests: 20, windowMs: 60_000 },
});
