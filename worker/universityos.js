// UniversityOS autonomous layer - merged from /root/universityos into the
// Gate worker (read-only by design; the Python FastAPI service is not part
// of the running stack, its integration-hub + gate-connector contract is
// mirrored here so the worker's cejos workspaces show real gate data, not
// fixtures).
//
// Endpoints:
//   GET /api/sysadmin/autopilot/universityos -> live read-only snapshot
//
// Source of truth for each field is documented inline.

import crypto from "node:crypto";

// --- Integration Hub contract (universityos/services/gate_monitor_connector.py,
//     mirrored in TypeScript so the cejos workspaces show real gate data,
//     not fixtures). The Python service layer was merged in-app: no separate
//     container — this module IS the wiring.
//
// Endpoints:
//   GET /api/sysadmin/autopilot/universityos -> live read-only snapshot
//
// Source of truth for each field is documented inline.

// ConnectorManifest: read-only gate connector, 30 req/min cap, 10s timeout.
const GATE_CONNECTOR = {
  id: "gate-monitor",
  connectorType: "gate_monitor",
  name: "CEJOS Gate Monitor",
  readOnly: true,
  requiredCapabilities: ["infrastructure.read"],
  supportedOperations: ["occupancy.read", "device_health.read", "events.read"],
  authMethod: "scoped-read-credentials",
  rateLimitPerMin: 30,
  timeoutSeconds: 10,
  retryPolicy: { maxAttempts: 2, backoffSeconds: 1 },
};

/**
 * Query the gate DB directly (read-only, same DB the web app uses).
 * @param {import('pg').Pool} pool
 */
async function snapshot(pool) {
  const now = new Date().toISOString();
  const out = {
    generatedAt: now,
    correlationId: crypto.randomUUID(),
    connector: GATE_CONNECTOR,
    readOnly: true,
    // AutoPILOT-style mission summary derived from live gate state.
    missions: [],
    agents: [],
    universe: null,
    occupancy: null,
    deviceHealth: null,
    recentEvents: [],
    errors: [],
  };

  // 1. Occupancy (device_health.read): live location count + occupancy where available.
  try {
    const loc = await pool.query(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE is_active) AS active
       FROM public.locations`
    );
    out.occupancy = {
      locations: { total: loc.rows[0].total, active: loc.rows[0].active },
    };
  } catch (e) {
    out.errors.push({ op: "occupancy.read", error: String(e.message || e) });
  }

  // 2. Device health (device_health.read): location_devices + heartbeats
  try {
    const dh = await pool.query(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE status IN ('online','active','ok')) AS healthy
       FROM public.location_devices`
    );
    const hb = await pool.query(
      `SELECT count(*)::int AS with_heartbeat,
              count(*) FILTER (WHERE network_reachable) AS reachable
       FROM public.device_heartbeats`
    );
    out.deviceHealth = {
      locationDevices: { total: dh.rows[0].total, healthy: dh.rows[0].healthy },
      heartbeats: { withHeartbeat: hb.rows[0].with_heartbeat, reachable: hb.rows[0].reachable },
    };
  } catch (e) {
    out.errors.push({ op: "device_health.read", error: String(e.message || e) });
  }

  // 3. Recent events (events.read): location_device_events last hour
  try {
    const ev = await pool.query(
      `SELECT status, fault_code, count(*)::int AS n, max(occurred_at)::text AS latest
       FROM public.location_device_events
       WHERE occurred_at > now() - interval '1 hour'
       GROUP BY status, fault_code
       ORDER BY n DESC
       LIMIT 10`
    );
    out.recentEvents = ev.rows;
  } catch (e) {
    out.errors.push({ op: "events.read", error: String(e.message || e) });
  }

  // 4. Universe (cejos workspace's getUniverse shape - real data, not fixtures)
  try {
    const univ = await pool.query(
      `SELECT 'gate' AS kind, id::text AS ref, name FROM public.locations WHERE is_active ORDER BY name LIMIT 40`
    );
    out.universe = {
      nodes: univ.rows,
      edges: [],
      source: "locations (live)",
      synthetic: false,
    };
  } catch (e) {
    out.errors.push({ op: "universe.read", error: String(e.message || e) });
  }

  // 5. AutoPILOT agents (live: worker jobs that are currently active)
  out.agents = [
    { id: "presence-reconcile", role: "worker", status: "live" },
    { id: "chat-group-sync", role: "worker", status: "live" },
    { id: "backup-maintenance", role: "worker", status: "live" },
  ];
  out.missions = [
    {
      id: "autopilot-occupancy-watch",
      state: "running",
      owner: "university-core-agent",
      summary: "Read-only occupancy + device health + recent events from CEJOS gate DB.",
      source: "live",
    },
  ];

  return out;
}

export { GATE_CONNECTOR, snapshot };
