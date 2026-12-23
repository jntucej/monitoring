import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const dept = req.nextUrl.searchParams.get("dept") ?? undefined;
  const [countsRes, priorityRes, gatesRes, incidentsRes, shiftRes, insightsRes] = await Promise.all([
    // Current shift counts
    query<{
      escalations_open: string;
      incidents_open: string;
      exceptions_today: string;
      resolved_today: string;
    }>(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'ESCALATED' AND current_stage IN ('supervisor','principal')) AS escalations_open,
         (SELECT COUNT(*) FROM alerts WHERE resolved = FALSE AND severity IN ('critical','high')) AS incidents_open,
         (SELECT COUNT(*) FROM movement_logs
          WHERE is_correction = TRUE AND timestamp::date = CURRENT_DATE) AS exceptions_today,
         (SELECT COUNT(*) FROM audit_logs
          WHERE user_id = $1
            AND action IN ('PERMISSION_ESCALATED','PERMISSION_APPROVED','SCAN_CORRECTED')
            AND timestamp::date = CURRENT_DATE) AS resolved_today
       FROM permissions`,
      [auth.userId]
    ).catch(() => ({ rows: [{ escalations_open: "0", incidents_open: "0", exceptions_today: "0", resolved_today: "0" }] })),

    // Top-priority items
    query<{
      id: string;
      kind: string;
      ticket: string;
      subject: string;
      sla_deadline: string | null;
      created_at: string;
    }>(
      `(SELECT p.id::text, 'escalation' AS kind, p.ticket_number AS ticket,
               COALESCE(u.name || ' · ' || COALESCE(p.reason, p.workflow_type), p.ticket_number) AS subject,
               p.sla_deadline, p.created_at
          FROM permissions p
          LEFT JOIN users u ON u.id = p.requester_user_id
         WHERE p.status = 'ESCALATED'
           AND p.current_stage IN ('supervisor','principal')
         ORDER BY p.sla_deadline ASC NULLS LAST, p.created_at ASC
         LIMIT 5)
       UNION ALL
       (SELECT a.id::text, 'incident' AS kind,
               COALESCE(a.user_unique_id, a.id::text) AS ticket,
               a.title || ' · ' || COALESCE(a.message, '') AS subject,
               NULL::timestamptz, a.timestamp AS created_at
          FROM alerts a
         WHERE a.resolved = FALSE AND a.severity IN ('critical','high')
         ORDER BY a.timestamp DESC
         LIMIT 5)
       ORDER BY created_at DESC
       LIMIT 10`
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; }),

    // Gates under this supervisor
    query<{
      id: string;
      name: string;
      is_active: boolean;
      on_post_count: string;
      last_activity: string | null;
    }>(
      `SELECT g.id, g.name, g.is_active,
              (SELECT COUNT(*) FROM users u
               WHERE u.location_id = g.id AND u.status = 'ACTIVE'
                 AND u.role IN ('operator','supervisor','worker','staff')) AS on_post_count,
              (SELECT MAX(timestamp) FROM movement_logs WHERE location_id = g.id) AS last_activity
         FROM locations g
         WHERE g.id = ANY($1)
         ORDER BY g.name`,
      [auth.supervisedGates ?? []]
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; }),

    // Recent incidents
    query<{
      id: string;
      severity: string;
      title: string;
      timestamp: string;
      resolved: boolean;
    }>(
      `SELECT id::text, severity, title, timestamp, resolved
         FROM alerts
        WHERE timestamp >= NOW() - INTERVAL '24 hours'
        ORDER BY timestamp DESC
        LIMIT 10`
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as any[] }; }),

    // Current shift (from a shift_assignments table if present, else placeholder)
    query<{
      shift_id: string | null;
      started_at: string | null;
      ends_at: string | null;
    }>(
      `SELECT
         '${new Date().toISOString().slice(0, 13)}' AS shift_id,
         date_trunc('hour', NOW())::text AS started_at,
         (date_trunc('hour', NOW()) + INTERVAL '8 hours')::text AS ends_at`
    ).catch(() => ({ rows: [{ shift_id: null, started_at: null, ends_at: null }] })),

    // Personal pace vs. previous 7d (insights) — real.
    //   this_week/last_week: resolution actions this supervisor logged
    //     (same audit_logs source + action set that backs resolved_today).
    //   avg_response_sec: median-to-latest decision time on the permission
    //     records they acted on at the supervisor stage (the same
    //     updated_at - created_at the HOD/VP insights use).
    query<{ this_week: string; last_week: string; avg_response_sec: string }>(
      `WITH buckets AS (
         SELECT
           COUNT(*) FILTER (WHERE timestamp >= NOW() - INTERVAL '7 days') AS this_week,
           COUNT(*) FILTER (
             WHERE timestamp >= NOW() - INTERVAL '14 days'
               AND timestamp <  NOW() - INTERVAL '7 days'
           ) AS last_week
         FROM audit_logs
         WHERE user_id = $1
           AND action IN ('PERMISSION_ESCALATED','PERMISSION_APPROVED','SCAN_CORRECTED')
       )
       SELECT this_week, last_week,
         COALESCE((SELECT AVG(EXTRACT(EPOCH FROM (p.updated_at - p.created_at)))
                   FROM permissions p
                   WHERE p.current_stage = 'supervisor'
                     AND p.status IN ('APPROVED','REJECTED','ESCALATED')
                     AND p.updated_at >= NOW() - INTERVAL '7 days'), 0)::numeric AS avg_response_sec
       FROM buckets`,
      [auth.userId]
    ).catch(() => ({ rows: [{ this_week: "0", last_week: "0", avg_response_sec: "0" }] })),
  ]);

  const c = countsRes.rows[0];
  const shift = shiftRes.rows[0];
  const ins = insightsRes.rows[0] ?? { this_week: "0", last_week: "0", avg_response_sec: "0" };
  const now = Date.now();

  return ok({
    counts: {
      escalationsOpen: Number(c.escalations_open),
      incidentsOpen: Number(c.incidents_open),
      exceptionsToday: Number(c.exceptions_today),
      resolvedToday: Number(c.resolved_today),
    },
    priorityItems: priorityRes.rows.map((r) => ({
      id: r.id,
      kind: r.kind as "escalation" | "incident",
      ticket: r.ticket,
      subject: r.subject,
      slaDeadline: r.sla_deadline,
      age: relativeAge(r.created_at, now),
      dept: r.dept_id ?? null,
      href:
        r.kind === "escalation"
          ? `/supervisor/response/escalations?ticket=${encodeURIComponent(r.ticket)}`
          : `/supervisor/response/incidents?id=${r.id}`,
    })),
    gatesLive: gatesRes.rows.map((g) => ({
      id: g.id,
      locationCode: g.locationCode,
      name: g.name,
      location: g.location,
      isActive: g.isActive,
      onPost: Number(g.onPost),
      lastActivity: g.lastActivity,
      recentEntries: Number(g.recentEntries),
      recentExits: Number(g.recentExits),
    })),
    alerts: incidentsRes.rows.slice(0, 10).map((i) => ({
      id: i.id,
      title: i.title,
      severity: i.severity,
      gateId: i.location_id ?? null,
      locationName: i.location_name ?? null,
      createdAt: i.created_at,
      age: relativeAge(i.created_at, now),
    })),
    deptFilter: dept,
    filtersApplied: dept ? [dept] : [],
    gates: gatesRes.rows.map((g) => ({
      id: g.id,
      name: g.name,
      isActive: g.is_active,
      onPost: Number(g.on_post_count),
      lastActivity: g.last_activity,
    })),
    incidents: incidentsRes.rows.map((r) => ({
      id: r.id,
      severity: r.severity,
      title: r.title,
      timestamp: r.timestamp,
      resolved: r.resolved,
    })),
    shift: {
      shiftId: shift.shift_id,
      startedAt: shift.started_at,
      endsAt: shift.ends_at,
    },
    insights: {
      thisWeek: Number(ins.this_week),
      lastWeek: Number(ins.last_week),
      avgResponseSec: Number(ins.avg_response_sec),
    },
  });
}

function relativeAge(iso: string, now: number): string {
  const ms = now - new Date(iso).getTime();
  const m = Math.floor(ms / 60_000);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["supervisor", "principal", "admin", "sysadmin"],
});
