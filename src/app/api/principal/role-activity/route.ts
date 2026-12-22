import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import { ok } from "@/server/http/response";
import { query } from "@/lib/postgres";
import type { AuthContext } from "@/lib/authContext";
import { log } from "@/lib/log";

export interface RoleActivity {
  role: string;
  activeUsers: number;
  recentEventsLast7Days: number;
  lastEventAt: string | null;
  lastIp: string | null;
  lastUserAgent: string | null;
}

async function handleGet(req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    // Active users per role from users table
    const { rows: userRows } = await query<
      { role: string; active_users: number }
    >(
      `SELECT role, COUNT(*)::int AS active_users
         FROM users
        WHERE status = 'ACTIVE'
        GROUP BY role
        ORDER BY active_users DESC`
    );

    // Recent audit events per role from last 7 days
    const { rows: auditRows } = await query<
      {
        role_context: string;
        recent_events: number;
        last_event_at: string | null;
        last_ip: string | null;
        last_user_agent: string | null;
      }
    >(
      `WITH recent AS (
         SELECT role_context, COUNT(*)::int AS recent_events,
                MAX(created_at) AS last_event_at
           FROM audit_events
          WHERE created_at > NOW() - INTERVAL '7 days'
          GROUP BY role_context
       ), latest AS (
         SELECT DISTINCT ON (role_context)
                role_context, ip_address, user_agent, created_at
           FROM audit_events
          ORDER BY role_context, created_at DESC
       )
       SELECT r.role_context AS role_context,
              r.recent_events,
              r.last_event_at,
              l.ip_address AS last_ip,
              l.user_agent AS last_user_agent
         FROM recent r
         LEFT JOIN latest l ON l.role_context = r.role_context`
    );

    // Per-day event counts (last 7 days, oldest → newest) for sparklines.
    const { rows: dailyRows } = await query<
      { role_context: string; day: string; n: number }
    >(
      `SELECT role_context,
              to_char(d.day, 'YYYY-MM-DD') AS day,
              COUNT(e.event_id)::int AS n
         FROM generate_series(
                CURRENT_DATE - INTERVAL '6 days',
                CURRENT_DATE,
                INTERVAL '1 day'
              ) AS d(day)
         CROSS JOIN (SELECT DISTINCT role_context FROM audit_events) rc
         LEFT JOIN audit_events e
                ON e.role_context = rc.role_context
               AND e.created_at::date = d.day::date
        GROUP BY rc.role_context, d.day
        ORDER BY rc.role_context, d.day`
    ).catch((err) => { log.error({ msg: "db.query.failed", err: String(err) }); return { rows: [] as Array<{ role_context: string; day: string; n: number }> }; });

    const seriesByRole = new Map<string, number[]>();
    for (const r of dailyRows) {
      const arr = seriesByRole.get(r.role_context) ?? [];
      arr.push(Number(r.n));
      seriesByRole.set(r.role_context, arr);
    }

    // Merge into map
    const map = new Map<string, RoleActivity>();
    for (const u of userRows) {
      map.set(u.role, {
        role: u.role,
        activeUsers: u.active_users,
        recentEventsLast7Days: 0,
        lastEventAt: null,
        lastIp: null,
        lastUserAgent: null,
      });
    }
    for (const a of auditRows) {
      const existing = map.get(a.role_context) ?? {
        role: a.role_context,
        activeUsers: 0,
        recentEventsLast7Days: 0,
        lastEventAt: null,
        lastIp: null,
        lastUserAgent: null,
      };
      existing.recentEventsLast7Days = a.recent_events ?? 0;
      existing.lastEventAt = a.last_event_at ?? null;
      existing.lastIp = a.last_ip ?? null;
      existing.lastUserAgent = a.last_user_agent ?? null;
      map.set(a.role_context, existing);
    }

    const result = Array.from(map.values())
      .sort((a, b) => b.activeUsers - a.activeUsers)
      .map((r) => ({
        role: r.role,
        activeUsers: r.activeUsers,
        recentEventsLast7Days: r.recentEventsLast7Days,
        lastEventAt: r.lastEventAt,
        lastIp: r.lastIp,
        lastUserAgent: r.lastUserAgent,
        series: seriesByRole.get(r.role) ?? [],
      }));

    return ok(result);
  } catch (err) {
    console.error("principal role-activity error:", err);
    return new Response(
      JSON.stringify({ success: false, error: "Internal error" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}

export const GET = withAuthorization(handleGet, { requiredRole: ['principal', 'vice_principal', 'admin', 'sysadmin'] });
