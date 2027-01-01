/**
 * GET /api/principal/audit
 *
 * P19/P20 — comprehensive audit ledger for the principal governance view.
 * Sources: audit_events (1665+ real rows) enriched with decisions join,
 * filtered by resource/action/actor/period. Returns summary counts for
 * the KPI strip + paginated rows for the table.
 *
 * Query params:
 *   limit   (default 50, max 200)
 *   offset  (default 0)
 *   resource — exact resource filter (e.g. "complaints", "leave_requests")
 *   action   — exact action filter
 *   since    — ISO date or relative ("7d", "30d")
 *   summary  — "1" to include aggregate counts in the response
 */

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import type { Role } from "@/lib/types";

const READ_ROLES: Role[] = ["principal", "admin", "sysadmin", "vice_principal"];

interface AuditRow {
  event_id: string;
  actor_id: string | null;
  actor_type: string | null;
  role_context: string | null;
  action: string;
  resource: string | null;
  resource_id: string | null;
  ip_address: string | null;
  latency_ms: number | null;
  before_state: unknown;
  after_state: unknown;
  created_at: string;
  actor_name: string | null;
  decision_no: string | null;
  decision_operation: string | null;
  decision_reason: string | null;
}

function parseSince(since: string | null): string | null {
  if (!since) return null;
  const now = new Date();
  switch (since) {
    case "24h":
      return new Date(now.getTime() - 24 * 3600_000).toISOString();
    case "7d":
      return new Date(now.getTime() - 7 * 86400_000).toISOString();
    case "30d":
      return new Date(now.getTime() - 30 * 86400_000).toISOString();
    case "90d":
      return new Date(now.getTime() - 90 * 86400_000).toISOString();
    default:
      // try ISO date
      const d = new Date(since);
      return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
}

async function implGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  const sp = req.nextUrl.searchParams;
  const limit = Math.min(Number(sp.get("limit") ?? 50) || 50, 200);
  const offset = Math.max(Number(sp.get("offset") ?? 0) || 0, 0);
  const resource = sp.get("resource") ?? "";
  const action = sp.get("action") ?? "";
  const resourceId = sp.get("resource_id") ?? "";
  const since = parseSince(sp.get("since"));
  const includeSummary = sp.get("summary") === "1";

  const where: string[] = [];
  const params: unknown[] = [];

  if (resource) {
    params.push(resource);
    where.push(`ae.resource = $${params.length}`);
  }
  if (action) {
    params.push(action);
    where.push(`ae.action = $${params.length}`);
  }
  if (resourceId) {
    params.push(resourceId);
    where.push(`ae.resource_id = $${params.length}`);
  }
  if (since) {
    params.push(since);
    where.push(`ae.created_at >= $${params.length}`);
  }

  const whereClause = where.length ? `AND ${where.join(" AND ")}` : "";

  const select = `
    SELECT ae.event_id, ae.actor_id, ae.actor_type, ae.role_context,
           ae.action, ae.resource, ae.resource_id,
           ae.ip_address::text AS ip_address, ae.latency_ms,
           ae.before_state, ae.after_state, ae.created_at,
           u.name AS actor_name,
           d.decision_no, d.operation AS decision_operation, d.reason AS decision_reason
      FROM public.audit_events ae
      LEFT JOIN public.users u ON u.id = ae.actor_id
      LEFT JOIN public.decisions d ON d.case_id = CASE WHEN ae.resource_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN ae.resource_id::uuid END AND d.created_at::date = ae.created_at::date
     ORDER BY ae.created_at DESC`;

  try {
    // Count total matching rows
    const countRes = await query<{ total: string }>(
      `SELECT COUNT(*)::text AS total FROM public.audit_events ae ${whereClause}`,
      params,
    );
    const total = Number(countRes.rows[0]?.total ?? 0);

    // Paginated rows
    const rowsRes = await query<AuditRow>(
      `${select}
        LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
      [...params, limit, offset],
    );

    // Aggregate counts for the KPI strip (last 7 days by action + top resources)
    let summary: {
      total7d: number;
      byAction: Array<{ action: string; count: number }>;
      topResources: Array<{ resource: string; count: number }>;
      uniqueActors: number;
    } | null = null;

    if (includeSummary) {
      const [aggRes, topRes, actorsRes] = await Promise.all([
        query<{ action: string; cnt: string }>(
          `SELECT action, COUNT(*)::text AS cnt FROM public.audit_events
            WHERE created_at >= NOW() - INTERVAL '7 days'
            GROUP BY 1 ORDER BY 2 DESC LIMIT 10`,
        ),
        query<{ resource: string | null; cnt: string }>(
          `SELECT resource, COUNT(*)::text AS cnt FROM public.audit_events
            WHERE created_at >= NOW() - INTERVAL '7 days'
            GROUP BY 1 ORDER BY 2 DESC LIMIT 8`,
        ),
        query<{ cnt: string }>(
          `SELECT COUNT(DISTINCT actor_id)::text AS cnt FROM public.audit_events
            WHERE created_at >= NOW() - INTERVAL '7 days'`,
        ),
      ]);
      summary = {
        total7d: 0,
        byAction: aggRes.rows.map((r) => ({ action: r.action, count: Number(r.cnt) })),
        topResources: topRes.rows.map((r) => ({ resource: r.resource ?? "unknown", count: Number(r.cnt) })),
        uniqueActors: Number(actorsRes.rows[0]?.cnt ?? 0),
      };
      const t7 = await query<{ cnt: string }>(
        `SELECT COUNT(*)::text AS cnt FROM public.audit_events WHERE created_at >= NOW() - INTERVAL '7 days'`,
      );
      summary.total7d = Number(t7.rows[0]?.cnt ?? 0);
    }

    return ok({
      decisions: rowsRes.rows,
      total,
      limit,
      offset,
      summary,
    });
  } catch (e) {
    return fail("INTERNAL", e instanceof Error ? e.message : "Failed to load audit ledger", 500);
  }
}

export const GET = withAuthorization(implGet, { requiredRole: READ_ROLES });
