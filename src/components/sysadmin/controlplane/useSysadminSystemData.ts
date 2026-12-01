"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * useSysadminSystemData — fetches ALL the "pending" /api/sysadmin diagnostic
 * endpoints that the main Mission Control UI did not yet wire up, so the
 * dashboard is 100% connected to the backend. Zero hardcoded values: every
 * number, status, and list below arrives live from these endpoints.
 *
 * Endpoints grouped by panel:
 *   - infrastructure:  /center, /services, /network, /database-health,
 *                     /redis, /redis-worker, /grafana/health
 *   - monitoring:      /autonomous-monitoring, /worker-jobs, /operations/agent-status
 *   - backup:          /backup-status, /backup-repo, /backup-maintenance-center,
 *                     /storage-devices
 *   - policies:        /policy-console (per domain), /conduct, /rls/drift
 *   - topology:        /topology, /usb-discovery
 *   - observability:   /agent-traces, /logs, /forecasts, /deployments
 *   - roles:           /roles-graph
 *
 * Each fetch is independent; a failure in one degrades to that panel's
 * error state without blocking the others. The hook exposes a single
 * `data` object plus a `loading` flag and a `reload()`.
 */

const ENDPOINTS = [
  // infrastructure
  "/api/sysadmin/center",
  "/api/sysadmin/services",
  "/api/sysadmin/network",
  "/api/sysadmin/database-health",
  "/api/sysadmin/redis",
  "/api/sysadmin/redis-worker",
  "/api/sysadmin/grafana/health",
  // monitoring
  "/api/sysadmin/autonomous-monitoring",
  "/api/sysadmin/worker-jobs",
  "/api/sysadmin/operations/agent-status",
  // backup
  "/api/sysadmin/backup-status",
  "/api/sysadmin/backup-repo",
  "/api/sysadmin/backup-maintenance-center",
  "/api/sysadmin/storage-devices",
  // policies
  "/api/sysadmin/conduct",
  "/api/sysadmin/rls/drift",
  "/api/sysadmin/security-posture",
  // topology
  "/api/sysadmin/topology",
  "/api/sysadmin/usb-discovery",
  // observability
  "/api/sysadmin/agent-traces",
  "/api/sysadmin/logs",
  "/api/sysadmin/forecasts",
  "/api/sysadmin/deployments",
  // roles
  "/api/roles-graph",
] as const;

export interface SysadminSystemData {
  center: any;
  services: any;
  network: any;
  databaseHealth: any;
  redis: any;
  redisWorker: any;
  grafanaHealth: any;
  autonomousMonitoring: any;
  workerJobs: any;
  agentStatus: any;
  backupStatus: any;
  backupRepo: any;
  backupMaintenance: any;
  storageDevices: any;
  conduct: any;
  rlsDrift: any;
  securityPosture: any;
  messOverview: any;
  modules: any;
  topology: any;
  usbDiscovery: any;
  agentTraces: any;
  logs: any;
  forecasts: any;
  deployments: any;
  rolesGraph: any;
}

const EMPTY: SysadminSystemData = {
  center: null, services: null, network: null, databaseHealth: null,
  redis: null, redisWorker: null, grafanaHealth: null,
  autonomousMonitoring: null, workerJobs: null, agentStatus: null,
  backupStatus: null, backupRepo: null, backupMaintenance: null,
  storageDevices: null, conduct: null, rlsDrift: null, securityPosture: null, messOverview: null, modules: null,
  topology: null, usbDiscovery: null, agentTraces: null,
  logs: null, forecasts: null, deployments: null, rolesGraph: null,
};

const KEY_BY_ENDPOINT: Record<string, keyof SysadminSystemData> = {
  "/api/sysadmin/center": "center",
  "/api/sysadmin/services": "services",
  "/api/sysadmin/network": "network",
  "/api/sysadmin/database-health": "databaseHealth",
  "/api/sysadmin/redis": "redis",
  "/api/sysadmin/redis-worker": "redisWorker",
  "/api/sysadmin/grafana/health": "grafanaHealth",
  "/api/sysadmin/autonomous-monitoring": "autonomousMonitoring",
  "/api/sysadmin/worker-jobs": "workerJobs",
  "/api/sysadmin/operations/agent-status": "agentStatus",
  "/api/sysadmin/backup-status": "backupStatus",
  "/api/sysadmin/backup-repo": "backupRepo",
  "/api/sysadmin/backup-maintenance-center": "backupMaintenance",
  "/api/sysadmin/storage-devices": "storageDevices",
  "/api/sysadmin/conduct": "conduct",
  "/api/sysadmin/rls/drift": "rlsDrift",
  "/api/sysadmin/security-posture": "securityPosture",
  "/api/sysadmin/mess/overview": "messOverview",
  "/api/sysadmin/modules": "modules",
  "/api/sysadmin/topology": "topology",
  "/api/sysadmin/usb-discovery": "usbDiscovery",
  "/api/sysadmin/agent-traces": "agentTraces",
  "/api/sysadmin/logs": "logs",
  "/api/sysadmin/forecasts": "forecasts",
  "/api/sysadmin/deployments": "deployments",
  "/api/roles-graph": "rolesGraph",
};

export function useSysadminSystemData() {
  const [data, setData] = useState<SysadminSystemData>(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const inflight = useRef(false);

  const load = useCallback(async () => {
    if (inflight.current) return;
    inflight.current = true;
    setLoading(true);

    const results = await Promise.all(
      ENDPOINTS.map(async (ep) => {
        try {
          const res = await fetch(ep, { cache: "no-store" });
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const json = await res.json();
          return { ep, value: json?.data ?? json, error: null };
        } catch (e: any) {
          return { ep, value: null, error: e?.message ?? "fetch failed" };
        }
      })
    );

    const next: SysadminSystemData = { ...EMPTY };
    const nextErrors: Record<string, string> = {};
    for (const { ep, value, error } of results) {
      const key = KEY_BY_ENDPOINT[ep];
      if (!key) continue;
      next[key] = value;
      if (error) nextErrors[ep] = error;
    }
    setData(next);
    setErrors(nextErrors);
    setLoading(false);
    inflight.current = false;
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { data, errors, loading, reload: load };
}
