/**
 * GET /api/principal/audit/[id]
 *
 * P19/P20 — full detail for a single audit event.
 * Returns the event row, its before/after state diff, linked decision
 * (if any), actor record, and 5 related events (same resource within
 * 24h) so the detail page can render a complete forensic record.
 */

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/types";

const READ_ROLES: Role[] = ["principal", "admin", "sysadmin", "vice_principal"];

async function implGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  // withAuthorization doesn't forward params; pull the id from the URL path.
  // /api/principal/audit/<uuid>
  const url = new URL(req.url);
  const segments = url.pathname.split("/").filter(Boolean);
  const eventId = segments[segments.length - 1] ?? "";
  if (!eventId) {
    return fail("NOT_FOUND", "Event ID required", 400);
  }

  try {
    const main = await query<Record<string, unknown>>(
      `SELECT ae.event_id, ae.actor_id, ae.actor_type, ae.role_context,
              ae.action, ae.resource, ae.resource_id,
              ae.ip_address::text AS ip_address, ae.latency_ms,
              ae.before_state, ae.after_state, ae.created_at,
              u.name AS actor_name, u.email AS actor_email, u.role AS actor_role,
              d.decision_no, d.operation AS decision_operation,
              d.authority_source, d.resulting_state, d.reason AS decision_reason,
              d.timestamp AS decision_at
         FROM public.audit_events ae
         LEFT JOIN public.users u ON u.id = ae.actor_id
         LEFT JOIN public.decisions d ON d.case_id = CASE WHEN ae.resource_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN ae.resource_id::uuid END
        WHERE ae.event_id = $1::uuid`,
      [eventId],
    );

    const row = main.rows[0];
    if (!row) {
      return fail("NOT_FOUND", "Audit event not found", 404);
    }

    // Compute a simple diff between before_state and after_state (JSONB objects)
    let stateDiff: Array<{ field: string; before: unknown; after: unknown }> = [];
    try {
      const before = (row.before_state as Record<string, unknown>) ?? {};
      const after = (row.after_state as Record<string, unknown>) ?? {};
      const keys = new Set([...Object.keys(before), ...Object.keys(after)]);
      for (const k of keys) {
        const b = before[k];
        const a = after[k];
        if (JSON.stringify(b) !== JSON.stringify(a)) {
          stateDiff.push({ field: k, before: b, after: a });
        }
      }
    } catch { /* before/after may be null */ }

    // 5 related events on the same resource within 24h
    const related = await query<Record<string, unknown>>(
      `SELECT ae.event_id, ae.action, ae.resource, ae.created_at,
              u.name AS actor_name
         FROM public.audit_events ae
         LEFT JOIN public.users u ON u.id = ae.actor_id
        WHERE ae.resource = $1
          AND ae.event_id != $2
          AND ae.created_at >= NOW() - INTERVAL '24 hours'
        ORDER BY ae.created_at DESC
        LIMIT 5`,
      [row.resource ?? "", eventId],
    );

    // 3 most recent events by the same actor
    const actorRecent = await query<Record<string, unknown>>(
      `SELECT event_id, action, resource, created_at
         FROM public.audit_events
        WHERE actor_id = $1::uuid
          AND event_id != $2::uuid
        ORDER BY created_at DESC
        LIMIT 3`,
      [row.actor_id ?? "", eventId],
    );

    return ok({
      event: {
        ...row,
        before_state: row.before_state ?? null,
        after_state: row.after_state ?? null,
      },
      stateDiff,
      relatedEvents: related.rows,
      actorRecentEvents: actorRecent.rows,
    });
  } catch (e) {
    return fail("INTERNAL", e instanceof Error ? e.message : "Failed to load audit event", 500);
  }
}

export const GET = withAuthorization(implGet, { requiredRole: READ_ROLES });
