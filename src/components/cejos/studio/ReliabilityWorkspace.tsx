// src/components/cejos/studio/ReliabilityWorkspace.tsx
// ─────────────────────────────────────────────────────────────────────────────
// Phase 3 — Reliability Center.
//
// A read-only operational health surface built on the four-state health model
// (HEALTHY / DEGRADED / UNAVAILABLE / UNKNOWN). Every verdict is derived from
// real evidence (the sysadmin state endpoint + the dedicated reliability
// feeds) — a successful HTTP call is never shown as "healthy", and a missing
// value is shown as UNKNOWN / UNAVAILABLE, never as a fabricated zero.
//
// Subsystems shown:
//   · Event relay (domain_outbox queue + dead letters)
//   · LLM circuit breaker
//   · Backup freshness
//   · Deployments
//   · Database connectivity
//   · Redis / Prometheus reachability
//
// No auto-remediation, no unsupported severity scores. Detected condition ≠
// suspected cause ≠ confirmed root cause — the UI only reports what the
// evidence says.
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useCallback, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Archive,
  Database,
  GitBranch,
  Server,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { useSystemState } from "@/components/cejos/studio/hooks/useSystemState";
import { useStudioData } from "@/components/cejos/studio/hooks/useStudioData";
import { useStudioEvents } from "@/components/cejos/studio/hooks/useStudioEvents";
import { studioGet } from "@/lib/studio/studioClient";
import {
  StudioPageHeader,
  RefreshButton,
  LoadingSkeleton,
  EmptyState,
  StatusChip,
} from "@/components/cejos/studio/primitives";
import {
  classifyHealth,
  llmCircuitEvidence,
  outboxEvidence,
  backupEvidence,
  deploymentEvidence,
  healthMeta,
  type SubsystemHealth,
} from "@/lib/studio/reliability";
import { FreshnessPill } from "@/components/cejos/studio/EvidenceBadge";

interface DeploymentFeed {
  source: string;
  deployments: Array<{ timestamp: string | null; status: string; detail: string }>;
}

interface BackupFeed {
  source: string;
  stale: boolean;
  lastBackupAgeHours: number | null;
  daily: unknown[];
  weekly: unknown[];
}

const HEALTH_TONE: Record<SubsystemHealth, "healthy" | "degraded" | "unavailable" | "unknown"> = {
  HEALTHY: "healthy",
  DEGRADED: "degraded",
  UNAVAILABLE: "unavailable",
  UNKNOWN: "unknown",
};

function HealthRow({
  icon: Icon,
  name,
  health,
  reason,
  detail,
  dataTimestamp,
  retrievedAt,
}: {
  icon: typeof Activity;
  name: string;
  health: SubsystemHealth;
  reason: string;
  detail: string;
  dataTimestamp: string | null;
  retrievedAt: string | null;
}) {
  return (
    <div className="studio-surface flex items-start gap-4 p-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold text-slate-900">{name}</h3>
          {/* Status is conveyed by a text label + dot, never colour alone. */}
          <StatusChip label={healthMeta(health).label} tone={HEALTH_TONE[health]} title={reason} />
          <span className="ml-auto">
            <FreshnessPill data={dataTimestamp ?? retrievedAt} />
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{reason}</p>
        <p className="mt-1 font-mono text-[10px] text-slate-400">{detail}</p>
      </div>
    </div>
  );
}

export function ReliabilityWorkspace() {
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  // Cross-workspace refresh: a health event bumps the reload key.
  useStudioEvents({ "system.health.changed": reload });

  const state = useSystemState(reloadKey);
  const deployments = useStudioData<DeploymentFeed>(
    (signal) => studioGet<DeploymentFeed>("/api/sysadmin/deployments?limit=20", { signal }),
    [reloadKey]
  );
  const backup = useStudioData<BackupFeed>(
    (signal) => studioGet<BackupFeed>("/api/sysadmin/backup-status", { signal }),
    [reloadKey]
  );

  const retrievedAt = useMemo(
    () => (state.lastFetchedAt ? new Date(state.lastFetchedAt).toISOString() : null),
    [state.lastFetchedAt]
  );

  // ── Build each subsystem's evidence + verdict from real data ──────────────
  const rows = useMemo(() => {
    const out: Array<React.ComponentProps<typeof HealthRow>> = [];
    const snap = state.data;

    // Event relay (outbox)
    if (snap) {
      const ev = outboxEvidence(snap.kernel.outbox, retrievedAt);
      const v = classifyHealth(ev);
      out.push({
        icon: Zap,
        name: "Event relay",
        health: v.health,
        reason: v.reason,
        detail: `pending ${snap.kernel.outbox.pending} · sent ${snap.kernel.outbox.sent} · dead ${snap.kernel.outbox.deadLetter}`,
        dataTimestamp: null,
        retrievedAt,
      });

      // LLM circuit breaker
      const circuitEv = llmCircuitEvidence(snap.kernel.llmCircuit, retrievedAt);
      const cv = classifyHealth(circuitEv);
      out.push({
        icon: ShieldCheck,
        name: "LLM circuit breaker",
        health: cv.health,
        reason: cv.reason,
        detail: `open ${snap.kernel.llmCircuit.open} · consecutive failures ${snap.kernel.llmCircuit.consecutiveFailures}`,
        dataTimestamp: snap.kernel.llmCircuit.lastProbeAt,
        retrievedAt,
      });

      // Database
      const db = snap.observability.database;
      out.push({
        icon: Database,
        name: "Database",
        health: db.available ? "HEALTHY" : "UNAVAILABLE",
        reason: db.available
          ? "PostgreSQL answered the state query."
          : "PostgreSQL is not available.",
        detail: `connections ${snap.observability.database.connections?.total ?? "—"}`,
        dataTimestamp: null,
        retrievedAt,
      });

      // Redis
      const redis = snap.observability.redis;
      out.push({
        icon: Server,
        name: "Redis (via Prometheus)",
        health: redis.reachable ? "HEALTHY" : "UNAVAILABLE",
        reason: redis.reachable
          ? "Reachable through the Prometheus probe."
          : "Not reachable through the Prometheus probe.",
        detail: `source ${redis.source}`,
        dataTimestamp: null,
        retrievedAt,
      });
    } else if (state.status === "error") {
      // The state endpoint refused (e.g. 403 for a non-sysadmin). Show
      // UNAVAILABLE, never a fabricated healthy state.
      out.push({
        icon: AlertTriangle,
        name: "System state",
        health: "UNAVAILABLE",
        reason: state.error?.message ?? "The system state endpoint is not available.",
        detail: "No evidence — the state endpoint did not answer.",
        dataTimestamp: null,
        retrievedAt: null,
      });
    }

    // Deployments
    if (deployments.data) {
      const failedRecent = deployments.data.deployments.filter((d) => d.status === "failed").length;
      const ev = deploymentEvidence(
        { source: deployments.data.source, count: deployments.data.deployments.length, failedRecent },
        deployments.lastFetchedAt ? new Date(deployments.lastFetchedAt).toISOString() : null
      );
      const v = classifyHealth(ev);
      out.push({
        icon: GitBranch,
        name: "Deployments",
        health: v.health,
        reason: v.reason,
        detail: `source ${deployments.data.source} · ${deployments.data.deployments.length} recent`,
        dataTimestamp: null,
        retrievedAt: deployments.lastFetchedAt ? new Date(deployments.lastFetchedAt).toISOString() : null,
      });
    }

    // Backup
    if (backup.data) {
      const ev = backupEvidence(
        {
          source: backup.data.source,
          stale: backup.data.stale,
          lastBackupAgeHours: backup.data.lastBackupAgeHours,
          hasDump: (backup.data.daily?.length ?? 0) + (backup.data.weekly?.length ?? 0) > 0,
        },
        backup.lastFetchedAt ? new Date(backup.lastFetchedAt).toISOString() : null
      );
      const v = classifyHealth(ev);
      out.push({
        icon: Archive,
        name: "Backup freshness",
        health: v.health,
        reason: v.reason,
        detail:
          backup.data.lastBackupAgeHours !== null
            ? `newest dump ${backup.data.lastBackupAgeHours}h old`
            : "no dump listed",
        dataTimestamp: null,
        retrievedAt: backup.lastFetchedAt ? new Date(backup.lastFetchedAt).toISOString() : null,
      });
    }

    return out;
  }, [state, deployments, backup, retrievedAt]);

  const loading = state.status === "loading" && !state.data;

  return (
    <div className="studio-scroll h-full overflow-y-auto">
      <div className="mx-auto w-full max-w-4xl space-y-5 px-4 py-6 sm:px-6 lg:px-8">
        <StudioPageHeader
          eyebrow="Reliability Center"
          title="Operational health"
          description="Evidence-driven health across the campus control plane. A 200 OK is never shown as healthy; a missing value is never shown as zero."
          actions={<RefreshButton onClick={reload} loading={loading} />}
        />

        {loading ? (
          <LoadingSkeleton rows={4} />
        ) : rows.length === 0 ? (
          <EmptyState
            icon={<AlertTriangle className="size-6" aria-hidden />}
            title="No reliability evidence available"
            hint="The health sources did not answer. Nothing is fabricated here."
          />
        ) : (
          <div className="grid gap-3">
            {rows.map((row) => (
              <HealthRow key={row.name} {...row} />
            ))}
          </div>
        )}

        <p className="text-center font-mono text-[10px] text-slate-400">
          Read-only · no auto-remediation · detected condition ≠ confirmed root cause
        </p>
      </div>
    </div>
  );
}

export default ReliabilityWorkspace;
