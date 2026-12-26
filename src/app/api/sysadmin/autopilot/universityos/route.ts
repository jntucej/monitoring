import { NextRequest } from "next/server";
import { withApiChain, type ApiChainContext } from "@/lib/api-chain";
import { ok, fail } from "@/server/http/response";
import type { AuthContext } from "@/lib/authContext";
import { query } from "@/lib/postgres";

/**
 * /api/sysadmin/autopilot/universityos — UniversityOS autonomous layer, merged
 * read-only into the CEJOS stack (source: /root/universityos, mirrored in
 * worker/universityos.js for the worker side).
 *
 * Read-only by design: it reflects the integration-hub contract of the
 * universityos Gate Monitor connector (occupancy.read, device_health.read,
 * events.read) against the live `cejos` DB. No writes, no external model
 * calls, no autopilot service dependency — everything here is a SELECT.
 */

const GATE_CONNECTOR = {
  id: "gate-monitor",
  connectorType: "gate_monitor",
  name: "CEJOS Gate Monitor",
  readOnly: true,
  requiredCapabilities: ["infrastructure.read"] as string[],
  supportedOperations: ["occupancy.read", "device_health.read", "events.read"],
  authMethod: "scoped-read-credentials",
  rateLimitPerMin: 30,
};

async function implGet(
  _req: NextRequest,
  _ctx: ApiChainContext<unknown, AuthContext>,
): Promise<Response> {
  const errors: Array<{ op: string; error: string }> = [];
  let occupancy: unknown = null;
  let deviceHealth: unknown = null;
  let recentEvents: unknown = null;
  let universe: unknown = null;

  // 1. occupancy.read — live locations
  try {
    const loc = await query<any>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE is_active) AS active
       FROM public.locations`
    );
    occupancy = { locations: loc.rows[0] };
  } catch (e) {
    errors.push({ op: "occupancy.read", error: String((e as Error).message || e) });
  }

  // 2. device_health.read — location_devices + heartbeats
  try {
    const dh = await query<any>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE status IN ('online','active','ok')) AS healthy
       FROM public.location_devices`
    );
    const hb = await query<any>(
      `SELECT count(*)::int AS with_heartbeat,
              count(*) FILTER (WHERE network_reachable) AS reachable
       FROM public.device_heartbeats`
    );
    deviceHealth = {
      locationDevices: dh.rows[0],
      heartbeats: hb.rows[0],
    };
  } catch (e) {
    errors.push({ op: "device_health.read", error: String((e as Error).message || e) });
  }

  // 3. events.read — location_device_events, last hour
  try {
    const ev = await query<any>(
      `SELECT status, fault_code, count(*)::int AS n, max(occurred_at)::text AS latest
       FROM public.location_device_events
       WHERE occurred_at > now() - interval '1 hour'
       GROUP BY status, fault_code
       ORDER BY n DESC
       LIMIT 10`
    );
    recentEvents = ev.rows;
  } catch (e) {
    errors.push({ op: "events.read", error: String((e as Error).message || e) });
  }

  // 4. universe — active locations as nodes (cejos universe workspace shape)
  try {
    const univ = await query<any>(
      `SELECT 'gate' AS kind, id::text AS ref, name
       FROM public.locations WHERE is_active ORDER BY name LIMIT 40`
    );
    universe = { nodes: univ.rows, edges: [], source: "locations (live)", synthetic: false };
  } catch (e) {
    errors.push({ op: "universe.read", error: String((e as Error).message || e) });
  }

  return ok({
    generatedAt: new Date().toISOString(),
    connector: GATE_CONNECTOR,
    readOnly: true,
    source: "universityos (merged, read-only)",
    missions: [
      {
        id: "autopilot-occupancy-watch",
        state: "running",
        owner: "university-core-agent",
        summary:
          "Read-only occupancy + device health + recent events from CEJOS gate DB (merged universityos layer).",
        source: "live",
      },
    ],
    agents: [
      { id: "presence-reconcile", role: "worker", status: "live" },
      { id: "chat-group-sync", role: "worker", status: "live" },
      { id: "backup-maintenance", role: "worker", status: "live" },
      { id: "university-core-agent", role: "agent", status: "merged" },
    ],
    occupancy,
    deviceHealth,
    recentEvents,
    universe,
    errors,
  });
}

export const GET = withApiChain(implGet, {
  route: "/api/sysadmin/autopilot/universityos",
  auth: "user",
  requiredRole: ["sysadmin", "admin"],
  rateLimit: { keyPrefix: "universityos_read", maxRequests: GATE_CONNECTOR.rateLimitPerMin },
});
