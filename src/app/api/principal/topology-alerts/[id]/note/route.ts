// src/app/api/principal/topology-alerts/[id]/note/route.ts
// GET  /api/principal/topology-alerts/[id]/note — topology audit event and
//      Principal Noted sign-offs recorded in public.audit_trail.
// POST /api/principal/topology-alerts/[id]/note — records a Principal Noted
//      sign-off in public.audit_trail (no topology_alert_notes table exists).
// Principal only.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { withMutationGuard } from "@/server/http/mutation-guard";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

const ACTION_KEY = "TOPOLOGY_MUTATION_NOTED";

function idFromPath(req: NextRequest): string | null {
  const m = req.nextUrl.pathname.match(/\/api\/principal\/topology-alerts\/([^/]+)\/note/);
  return m?.[1] ? decodeURIComponent(m[1]) : null;
}

async function loadNotes(alertId: string) {
  const { rows } = await query<{
    id: string;
    actor_id: string | null;
    actor_role: string | null;
    reason: string | null;
    payload_snapshot: unknown;
    created_at: string;
  }>(
    `SELECT id::text AS id, actor_id::text AS actor_id, actor_role, reason,
            payload_snapshot, created_at::text AS created_at
       FROM public.audit_trail
      WHERE action_key = $1
        AND payload_snapshot->>'alertId' = $2
      ORDER BY created_at DESC
      LIMIT 50`,
    [ACTION_KEY, alertId],
  );
  return rows.map((r) => ({
    id: r.id,
    actorId: r.actor_id,
    actorRole: r.actor_role,
    note: r.reason,
    payload: r.payload_snapshot,
    createdAt: r.created_at,
  }));
}

async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const alertId = idFromPath(req);
    if (!alertId) {
      return fail("VALIDATION", "alert id not found in path", 400);
    }

    const [eventRes, notes] = await Promise.all([
      query<{
        event_id: string;
        actor_id: string;
        role_context: string;
        action: string;
        resource: string;
        resource_id: string | null;
        before_state: unknown;
        after_state: unknown;
        created_at: string;
      }>(
        `SELECT event_id::text AS event_id, actor_id::text AS actor_id,
                role_context, action, resource, resource_id,
                before_state, after_state, created_at::text AS created_at
           FROM public.audit_events
          WHERE event_id::text = $1
             OR (resource = 'topology' AND resource_id = $1)
          ORDER BY created_at DESC
          LIMIT 1`,
        [alertId],
      ),
      loadNotes(alertId),
    ]);

    const event = eventRes.rows[0]
      ? {
          id: eventRes.rows[0].event_id,
          actorId: eventRes.rows[0].actor_id,
          roleContext: eventRes.rows[0].role_context,
          action: eventRes.rows[0].action,
          resource: eventRes.rows[0].resource,
          resourceId: eventRes.rows[0].resource_id,
          beforeState: eventRes.rows[0].before_state,
          afterState: eventRes.rows[0].after_state,
          createdAt: eventRes.rows[0].created_at,
        }
      : null;

    return ok({
      alertId,
      event,
      notes,
      count: notes.length,
    });
  } catch (err) {
    console.error("principal/topology-alerts/[id]/note GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load topology alert notes.", 500);
  }
}

async function handlePost(req: NextRequest, ctx: { auth: AuthContext }) {
  try {
    const alertId = idFromPath(req);
    if (!alertId) {
      return fail("VALIDATION", "alert id not found in path", 400);
    }

    const body = (await req.json().catch(() => null)) as {
      note?: unknown;
      reason?: unknown;
      summary?: unknown;
    } | null;
    const rawNote =
      typeof body?.note === "string"
        ? body.note
        : typeof body?.reason === "string"
          ? body.reason
          : typeof body?.summary === "string"
            ? body.summary
            : "";
    const note = rawNote.trim().slice(0, 1000);
    const reason = note || `Principal Noted sign-off on topology alert ${alertId}`;

    const { rows } = await query<{ id: string; created_at: string }>(
      `INSERT INTO public.audit_trail
         (actor_id, actor_role, action_key, is_noted_audit, reason, payload_snapshot)
       VALUES ($1::uuid, $2, $3, TRUE, $4, $5::jsonb)
       RETURNING id::text AS id, created_at::text AS created_at`,
      [
        ctx.auth.userId,
        ctx.auth.role,
        ACTION_KEY,
        reason,
        JSON.stringify({ alertId, note: note || null, signedAt: new Date().toISOString() }),
      ],
    );

    const notes = await loadNotes(alertId);

    return ok({
      alertId,
      noted: true,
      reason,
      auditId: rows[0]?.id ?? null,
      createdAt: rows[0]?.created_at ?? new Date().toISOString(),
      notes,
      count: notes.length,
    });
  } catch (err) {
    console.error("principal/topology-alerts/[id]/note POST:", err);
    return fail("INTERNAL_ERROR", "Failed to record topology alert note.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["principal"],
});

export const POST = withMutationGuard(handlePost, {
  requiredRole: ["principal"],
  rateLimit: { keyPrefix: "principal-topology-alert-note", maxRequests: 30, windowMs: 60_000 },
});
