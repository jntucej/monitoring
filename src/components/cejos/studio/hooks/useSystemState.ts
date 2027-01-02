// src/components/cejos/studio/hooks/useSystemState.ts
// ─────────────────────────────────────────────────────────────────────────────
// Phase 3 — shared fetch of the sysadmin custodian state endpoint.
//
// `/api/sysadmin/state` is the single zero-hardcoding state source (kernel
// health, observability, backup). The Reliability Center consumes it through
// this hook so the fetch + abort + freshness lifecycle is identical to every
// other studio data hook (useStudioData).
//
// The endpoint is sysadmin-only; a non-sysadmin caller receives a 403 and the
// hook surfaces it as an error the workspace renders as UNAVAILABLE — it never
// fabricates a state.
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useStudioData } from "@/components/cejos/studio/hooks/useStudioData";
import { studioGet } from "@/lib/studio/studioClient";

/** The slice of /api/sysadmin/state the Reliability Center needs. */
export interface SystemStateSnapshot {
  kernel: {
    outbox: { pending: number; sent: number; deadLetter: number; total: number };
    llmCircuit: { open: boolean; lastProbeAt: string | null; consecutiveFailures: number };
  };
  llmCircuitOpen: boolean;
  observability: {
    redis: { reachable: boolean; source: string };
    prometheus: { ok: boolean };
    infrastructure: { hostname: string; uptimeSeconds: number } | null;
    database: { available: boolean; connections?: { total: number } };
    workerJobs: unknown[] | null;
  };
  backup: {
    deployments: unknown[] | null;
    lastBackupAt: string | null;
  };
}

export function useSystemState(reloadKey?: number) {
  return useStudioData<SystemStateSnapshot>(
    (signal) => studioGet<SystemStateSnapshot>("/api/sysadmin/state", { signal }),
    [reloadKey ?? 0]
  );
}
