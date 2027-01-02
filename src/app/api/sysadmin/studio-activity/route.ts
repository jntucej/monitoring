// src/app/api/sysadmin/studio-activity/route.ts
// ─────────────────────────────────────────────────────────────────────────────
// GET /api/sysadmin/studio-activity — the Studio Activity Timeline.
//
// Reads the REAL `public.audit_events` table (migration 20270115000001) with
// its actual columns — event_id, actor_id, actor_type, role_context,
// entity_scope, action, resource, resource_id, before_state, after_state,
// latency_ms, created_at — joined to `public.users` for the actor display name
// and login_identifier. (The sibling /api/sysadmin/logs route queries this
// table with non-existent columns id/user_id/role/details; this route does NOT
// copy that pattern.)
//
// Audit vs telemetry are distinguished: every row here is an *audit* record
// (actor_type + role_context + action). Telemetry (agent_traces, outbox) is a
// separate source and is never mixed into this feed as if it were an audit.
//
// Filters: ?actor=, ?action=, ?resource=, ?from=, ?to= (ISO), ?limit=,
// ?before=<event_id> (keyset pagination). Bounded: limit clamped to [1,200].
//
// Read-only, sysadmin+admin, rate-limited. No mutation, no fabricated events.
// ─────────────────────────────────────────────────────────────────────────────
import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface ActivityRow {
  event_id: string;
  actor_id: string;
  actor_type: string;
  role_context: string;
  entity_scope: string | null;
  action: string;
  resource: string;
  resource_id: string | null;
  before_state: unknown;
  after_state: unknown;
  latency_ms: number | null;
  created_at: string;
  actor_name: string | null;
  actor_login: string | null;
}

async function implGet(
  req: NextRequest,
  ctx: ApiChainContext<unknown, AuthContext>
): Promise<Response> {
  const { auth } = ctx;
  const searchParams = req.nextUrl.searchParams;

  // ── Bounded filters ───────────────────────────────────────────────────────
  const limitRaw = Number(searchParams.get("limit") ?? "50");
  const limit = Number.isInteger(limitRaw) ? Math.min(Math.max(limitRaw, 1), 200) : 50;

  const actor = searchParams.get("actor");
  const action = searchParams.get("action");
  const resource = searchParams.get("resource");
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const before = searchParams.get("before");

  if (actor && !UUID_RE.test(actor)) {
    return fail("BAD_REQUEST", "actor must be a UUID.", 400);
  }
  if (before && !UUID_RE.test(before)) {
    return fail("BAD_REQUEST", "before (cursor) must be a UUID.", 400);
  }

  const params: unknown[] = [limit];
  const where: string[] = [];

  if (actor) {
    params.push(actor);
    where.push(`ae.actor_id = $${params.length}::uuid`);
  }
  if (action) {
    params.push(action.slice(0, 120));
    where.push(`ae.action = $${params.length}`);
  }
  if (resource) {
    params.push(resource.slice(0, 120));
    where.push(`ae.resource = $${params.length}`);
  }
  if (from) {
    const d = new Date(from);
    if (Number.isNaN(d.getTime())) return fail("BAD_REQUEST", "from must be an ISO timestamp.", 400);
    params.push(d.toISOString());
    where.push(`ae.created_at >= $${params.length}::timestamptz`);
  }
  if (to) {
    const d = new Date(to);
    if (Number.isNaN(d.getTime())) return fail("BAD_REQUEST", "to must be an ISO timestamp.", 400);
    params.push(d.toISOString());
    where.push(`ae.created_at <= $${params.length}::timestamptz`);
  }

  // Keyset pagination: walk backwards through created_at + event_id so a
  // concurrent insert cannot shift the page boundary.
  if (before) {
    const cursor = await query<{ created_at: string; event_id: string }>(
      `SELECT created_at::text, event_id::text FROM public.audit_events WHERE event_id = $1::uuid`,
      [before]
    ).catch((err) => {
      log.error({ msg: "db.query.failed", err: String(err) });
      return { rows: [] as Array<{ created_at: string; event_id: string }> };
    });
    const row = cursor.rows[0];
    if (!row) {
      return fail("NOT_FOUND", "Cursor event not found.", 404);
    }
    params.push(row.created_at, before);
    where.push(
      `(ae.created_at, ae.event_id) < ($${params.length - 1}::timestamptz, $${params.length}::uuid)`
    );
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const res = await query<ActivityRow>(
    `SELECT ae.event_id::text,
            ae.actor_id::text,
            ae.actor_type,
            ae.role_context,
            ae.entity_scope,
            ae.action,
            ae.resource,
            ae.resource_id,
            ae.before_state,
            ae.after_state,
            ae.latency_ms,
            ae.created_at::text,
            u.name  AS actor_name,
            u.login_identifier AS actor_login
       FROM public.audit_events ae
       LEFT JOIN public.users u ON u.id = ae.actor_id
       ${whereSql}
       ORDER BY ae.created_at DESC, ae.event_id DESC
       LIMIT $1`,
    params,
    { currentUserId: auth.userId, currentRole: auth.role }
  );

  const events = res.rows.map((r) => ({
    eventId: r.event_id,
    actorId: r.actor_id,
    actorType: r.actor_type,
    roleContext: r.role_context,
    entityScope: r.entity_scope,
    action: r.action,
    resource: r.resource,
    resourceId: r.resource_id,
    beforeState: r.before_state ?? null,
    afterState: r.after_state ?? null,
    latencyMs: r.latency_ms,
    createdAt: r.created_at,
    actorName: r.actor_name,
    actorLogin: r.actor_login,
  }));

  return ok({
    events,
    count: events.length,
    // The oldest event on this page is the next page's "before" cursor.
    nextBefore: events.length === limit ? events[events.length - 1].eventId : null,
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/sysadmin/studio-activity",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "sysadmin_studio_activity", maxRequests: 60 },
});
