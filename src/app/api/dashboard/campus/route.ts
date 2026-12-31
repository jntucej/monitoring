// src/app/api/dashboard/campus/route.ts
//
// Phase H — Campus operations dashboard aggregate.
//
// Returns live KPIs for the operations dashboard:
//   - Today's IN/OUT movement counts & current occupancy
//   - Device health summary (online/offline/degraded/unknown counts)
//   - Mess status (active events, tokens issued)
//   - Attendance summary for today
//
// All reads are server-side; authorization required.

import { NextRequest } from "next/server";
import { withApiChain } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";
import { log } from "@/lib/log";
import type { AuthContext } from "@/lib/authContext";

export const dynamic = "force-dynamic";

async function handleGet(_req: NextRequest, { auth: _auth }: { auth: AuthContext }) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const tomorrow = new Date(today.getTime() + 24 * 60 * 60 * 1000);

  try {
    const [
      movementRes,
      occupancyRes,
      devicesRes,
      messActiveRes,
      messTokensRes,
      attendanceRes,
    ] = await Promise.all([
      // Today's IN/OUT movement counts
      query<{ direction: string; count: number }>(
        `SELECT direction, COUNT(*)::int AS count
           FROM movement_logs
          WHERE timestamp >= $1::timestamptz
            AND timestamp < $2::timestamptz
          GROUP BY direction`,
        [today.toISOString(), tomorrow.toISOString()]
      ),
      // Current occupancy headcount
      query<{ current_status: string; count: number }>(
        `SELECT current_status, COUNT(*)::int AS count
           FROM campus_occupancy
          GROUP BY current_status`
      ),
      // Device health summary
      query<{ state: string; count: number }>(
        `SELECT state, COUNT(*)::int AS count
           FROM (
             SELECT DISTINCT ON (device_id) device_id, state
               FROM device_heartbeats
              ORDER BY device_id, recorded_at DESC
           ) hb
          GROUP BY state`
      ),
      // Mess: active special events + tokens issued today
      query<{ active_events: number }>(
        `SELECT COUNT(*)::int AS active_events
           FROM mess_special_events
          WHERE status = 'active'`,
      ),
      query<{ tokens_issued: number }>(
        `SELECT COUNT(*)::int AS tokens_issued
           FROM mess_event_tokens
          WHERE created_at >= $1::timestamptz`,
        [today.toISOString()]
      ),
      // Attendance today from interval logic (movement-based presence)
      query<{ present_people: number }>(
        `SELECT COUNT(DISTINCT user_id)::int AS present_people
           FROM movement_logs
          WHERE timestamp >= $1::timestamptz
            AND timestamp < $2::timestamptz
            AND direction = 'IN'`,
        [today.toISOString(), tomorrow.toISOString()]
      ),
    ]);

    const byDir: Record<string, number> = {};
    for (const r of movementRes.rows) byDir[r.direction] = Number(r.count);
    const byStatus: Record<string, number> = {};
    for (const r of occupancyRes.rows) byStatus[r.current_status] = Number(r.count);
    const byState: Record<string, number> = {};
    for (const r of devicesRes.rows) byState[r.state] = Number(r.count);

    const data = {
      date: today.toISOString().slice(0, 10),
      movements: {
        entries: byDir.IN ?? 0,
        exits: byDir.OUT ?? 0,
        total: (byDir.IN ?? 0) + (byDir.OUT ?? 0),
      },
      occupancy: {
        inside: byStatus.IN ?? 0,
        outside: byStatus.OUT ?? 0,
        total: (byStatus.IN ?? 0) + (byStatus.OUT ?? 0),
      },
      devices: {
        online: byState.online ?? 0,
        offline: byState.offline ?? 0,
        degraded: byState.degraded ?? 0,
        unknown: byState.unknown ?? 0,
        maintenance: byState.maintenance ?? 0,
        total:
          (byState.online ?? 0) +
          (byState.offline ?? 0) +
          (byState.degraded ?? 0) +
          (byState.unknown ?? 0) +
          (byState.maintenance ?? 0),
      },
      mess: {
        active_events: Number(messActiveRes.rows[0]?.active_events ?? 0),
        tokens_issued_today: Number(messTokensRes.rows[0]?.tokens_issued ?? 0),
      },
      attendance: {
        present_people_today: Number(attendanceRes.rows[0]?.present_people ?? 0),
      },
    };

    return ok(data);
  } catch (err) {
    log.error({ msg: "dashboard.campus.get.failed", err: String(err) });
    return fail("INTERNAL_ERROR", "Failed to load campus dashboard.", 500);
  }
}

export const GET = withApiChain(handleGet, {
  route: "/api/dashboard/campus",
  auth: "user",
  requiredRole: ["admin", "sysadmin", "operator", "supervisor", "hod", "hostel_manager", "deputy_warden", "mess_incharge"],
  rateLimit: { keyPrefix: "dashboard_campus", maxRequests: 60 },
});
