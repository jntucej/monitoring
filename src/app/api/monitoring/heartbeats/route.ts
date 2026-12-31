// src/app/api/monitoring/heartbeats/route.ts
// GET /api/monitoring/heartbeats — terminal heartbeat rows + summary.
// Reads public.terminal_heartbeats (migration 20271225000008); the legacy
// `heartbeats` table does not exist.

import { NextRequest } from "next/server";
import { withAuthorization } from "@/middleware/authorization";
import type { AuthContext } from "@/lib/authContext";
import { ok, fail } from "@/server/http/response";
import { query } from "@/lib/postgres";

interface HeartbeatRow {
  device_id: string;
  gate_id: string | null;
  status: string;
  last_seen_at: string;
  offline_buffer_depth: number;
}

async function handleGet(_req: NextRequest, _ctx: { auth: AuthContext }) {
  try {
    const { rows } = await query<HeartbeatRow>(
      `SELECT device_id, gate_id, status,
              last_seen_at::text AS last_seen_at, offline_buffer_depth
         FROM public.terminal_heartbeats
        ORDER BY last_seen_at DESC`,
    );

    const now = Date.now();
    const enriched = rows.map((r) => {
      const ageMs = now - new Date(r.last_seen_at).getTime();
      const ageMinutes = Number.isFinite(ageMs) ? Math.max(0, Math.round(ageMs / 60_000)) : 0;
      const is_offline = r.status === "OFFLINE" || ageMinutes >= 5;
      return {
        device_id: r.device_id,
        location_id: r.gate_id,
        gate_id: r.gate_id,
        status: r.status,
        last_seen_at: r.last_seen_at,
        offline_buffer_depth: Number(r.offline_buffer_depth ?? 0),
        age_minutes: ageMinutes,
        is_offline,
      };
    });

    const summary = {
      online: enriched.filter((r) => !r.is_offline && r.status === "ONLINE").length,
      degraded: enriched.filter((r) => !r.is_offline && r.status === "DEGRADED").length,
      offline: enriched.filter((r) => r.is_offline).length,
      total: enriched.length,
    };

    return ok({ rows: enriched, summary });
  } catch (err) {
    console.error("monitoring/heartbeats GET:", err);
    return fail("INTERNAL_ERROR", "Failed to load heartbeats.", 500);
  }
}

export const GET = withAuthorization(handleGet, {
  requiredRole: ["admin", "sysadmin", "supervisor", "hod", "principal"],
});
