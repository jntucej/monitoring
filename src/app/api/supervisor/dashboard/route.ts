import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { fail, ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

async function handleGet(req: NextRequest, { auth }: { auth: AuthContext }) {
  const dept = req.nextUrl.searchParams.get("dept") ?? undefined;
  const gateIds = auth.supervisedGates ?? (auth.gateId ? [auth.gateId] : []);

  try {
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
        [auth.userId],
      ),

      // Top-priority items
      query<{
        id: string;
        kind: string;
        ticket: string;
        subject: string;
        sla_deadline: string | null;
        created_at: string;
        dept_id: string | null;
      }>(
        `(SELECT p.id::text, 'escalation' AS kind, p.ticket_number AS ticket,
                 COALESCE(u.name || ' · ' || COALESCE(p.reason, p.workflow_type), p.ticket_number) AS subject,
                 p.sla_deadline::text AS sla_deadline, p.created_at::text AS created_at,
                 p.branch AS dept_id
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
                 NULL::text AS sla_deadline, a.timestamp::text AS created_at,
                 NULL::text AS dept_id
            FROM alerts a
           WHERE a.resolved = FALSE AND a.severity IN ('critical','high')
           ORDER BY a.timestamp DESC
           LIMIT 5)
         ORDER BY created_at DESC
         LIMIT 10`,
      ),

      // Gates under this supervisor
      query<{
        id: string;
        name: string;
        is_active: boolean;
        location_code: string | null;
        location: string | null;
        on_post_count: string;
        last_activity: string | null;
        recent_entries: string;
        recent_exits: string;
      }>(
        `SELECT l.id::text AS id, l.name, l.is_active,
                l.location_code, l.location,
                (SELECT COUNT(*) FROM users u
                 WHERE u.location_id = l.id AND u.status = 'ACTIVE'
                   AND u.role IN ('operator','supervisor','worker','staff'))::text AS on_post_count,
                (SELECT MAX(ml.timestamp)::text FROM movement_logs ml
                  WHERE ml.location_id = l.id) AS last_activity,
                (SELECT COUNT(*) FROM movement_logs ml
                  WHERE ml.location_id = l.id
                    AND ml.timestamp::date = CURRENT_DATE
                    AND ml.direction = 'IN')::text AS recent_entries,
                (SELECT COUNT(*) FROM movement_logs ml
                  WHERE ml.location_id = l.id
                    AND ml.timestamp::date = CURRENT_DATE
                    AND ml.direction = 'OUT')::text AS recent_exits
           FROM locations l
          WHERE l.id = ANY($1::uuid[])
          ORDER BY l.name`,
        [gateIds],
      ),

      // Recent incidents
      query<{
        id: string;
        severity: string;
        title: string;
        message: string | null;
        timestamp: string;
        resolved: boolean;
        location_id: string | null;
        location_name: string | null;
      }>(
        `SELECT a.id::text AS id, a.severity, a.title, a.message,
                a.timestamp::text AS timestamp, a.resolved,
                a.location_id::text AS location_id, l.name AS location_name
           FROM alerts a
           LEFT JOIN locations l ON l.id = a.location_id
          WHERE a.timestamp >= NOW() - INTERVAL '24 hours'
          ORDER BY a.timestamp DESC
          LIMIT 10`,
      ),

      // Current shift — the supervisor's live/upcoming security shift record
      query<{
        shift_id: string | null;
        started_at: string | null;
        ends_at: string | null;
      }>(
        `SELECT id::text AS shift_id, starts_at::text AS started_at, ends_at::text AS ends_at
           FROM security_shifts
          WHERE supervisor_id = $1::uuid
            AND ends_at >= now()
          ORDER BY starts_at ASC
          LIMIT 1`,
        [auth.userId],
      ),

      // Personal pace vs. previous 7d (insights) — real.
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
        [auth.userId],
      ),
    ]);

    const c = countsRes.rows[0] ?? {
      escalations_open: "0",
      incidents_open: "0",
      exceptions_today: "0",
      resolved_today: "0",
    };
    const shift = shiftRes.rows[0] ?? { shift_id: null, started_at: null, ends_at: null };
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
        locationCode: g.location_code,
        name: g.name,
        location: g.location,
        isActive: g.is_active,
        onPost: Number(g.on_post_count),
        lastActivity: g.last_activity,
        recentEntries: Number(g.recent_entries),
        recentExits: Number(g.recent_exits),
      })),
      alerts: incidentsRes.rows.slice(0, 10).map((i) => ({
        id: i.id,
        title: i.title,
        severity: i.severity,
        gateId: i.location_id,
        locationName: i.location_name,
        createdAt: i.timestamp,
        age: relativeAge(i.timestamp, now),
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
  } catch (err) {
    log.error({ msg: "supervisor.dashboard.get.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to load supervisor dashboard.", 500);
  }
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
