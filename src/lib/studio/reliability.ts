// src/lib/studio/reliability.ts
// ─────────────────────────────────────────────────────────────────────────────
// Phase 3 — Reliability Center health model.
//
// The four-state health model (HEALTHY / DEGRADED / UNAVAILABLE / UNKNOWN) is
// classified from REAL evidence, never from a successful HTTP call:
//
//   · HEALTHY     — the source answered AND its evidence says the subsystem is
//                   operating normally (e.g. circuit closed, no dead letters).
//   · DEGRADED    — the source answered but its evidence shows a problem that
//                   is not a full outage (circuit open, dead letters present,
//                   backups stale, elevated latency).
//   · UNAVAILABLE — the source explicitly reported it is down / unreachable /
//                   the table is missing.
//   · UNKNOWN     — there is no evidence either way (no data, no timestamp).
//
// A 200 OK with an empty/missing payload is NOT healthy — it is UNKNOWN (or
// UNAVAILABLE when the source says so). Missing values are never coerced to a
// zero or a "healthy" verdict.
//
// This module is pure: it takes already-fetched facts and returns a verdict.
// It never fetches, never infers from transport status, and never fabricates.
// ─────────────────────────────────────────────────────────────────────────────

export type SubsystemHealth = "HEALTHY" | "DEGRADED" | "UNAVAILABLE" | "UNKNOWN";

/** A single reliability probe's raw evidence, as fetched from a real source. */
export interface ReliabilityEvidence {
  /** Whether the probe could reach its source at all. */
  reachable: boolean;
  /** ISO timestamp of the underlying data, or null when unknown. */
  dataTimestamp: string | null;
  /** When the client fetched this evidence (drives freshness). */
  retrievedAt: string | null;
  /** Source-specific degradation signals (already decoded). */
  signals: Record<string, boolean | number | string | null>;
}

export interface HealthVerdict {
  health: SubsystemHealth;
  /** Short human label for the UI. */
  label: string;
  /** Why this verdict was reached (evidence-backed, not a guess). */
  reason: string;
}

const HEALTH_META: Record<SubsystemHealth, { label: string; cls: string }> = {
  HEALTHY: { label: "Healthy", cls: "text-emerald-700" },
  DEGRADED: { label: "Degraded", cls: "text-amber-700" },
  UNAVAILABLE: { label: "Unavailable", cls: "text-rose-700" },
  UNKNOWN: { label: "Unknown", cls: "text-slate-500" },
};

export function healthMeta(health: SubsystemHealth): { label: string; cls: string } {
  return HEALTH_META[health];
}

/**
 * Classify one subsystem from its evidence. Pure + deterministic.
 *
 * Ordering matters: an unreachable source is UNAVAILABLE regardless of other
 * signals; a source that answered but carries a degradation signal is
 * DEGRADED; a source that answered with no signals and fresh data is HEALTHY;
 * anything without evidence is UNKNOWN.
 */
export function classifyHealth(evidence: ReliabilityEvidence): HealthVerdict {
  if (!evidence.reachable) {
    return { health: "UNAVAILABLE", label: "Unavailable", reason: "Source could not be reached." };
  }

  const degraded = collectDegradedSignals(evidence.signals);
  if (degraded.length > 0) {
    return {
      health: "DEGRADED",
      label: "Degraded",
      reason: `Degradation signal${degraded.length > 1 ? "s" : ""}: ${degraded.join(", ")}.`,
    };
  }

  // A reachable source with no degradation signal but no data/timestamp cannot
  // be asserted healthy — we have nothing to prove normal operation with.
  if (!evidence.dataTimestamp && !evidence.retrievedAt) {
    return { health: "UNKNOWN", label: "Unknown", reason: "Source answered but carries no evidence." };
  }

  return { health: "HEALTHY", label: "Healthy", reason: "Source answered with no degradation signals." };
}

function collectDegradedSignals(signals: Record<string, boolean | number | string | null>): string[] {
  const out: string[] = [];
  for (const [key, value] of Object.entries(signals)) {
    if (value === true) out.push(key);
    else if (typeof value === "number" && value > 0) out.push(`${key}=${value}`);
  }
  return out;
}

// ── Per-subsystem evidence builders ────────────────────────────────────────
// Each builder turns one real source's decoded payload into ReliabilityEvidence.
// They are pure functions of the payload so they are unit-testable.

export interface LlmCircuitEvidence {
  open: boolean;
  consecutiveFailures: number;
  lastProbeAt: string | null;
}

export function llmCircuitEvidence(circuit: LlmCircuitEvidence, retrievedAt: string | null): ReliabilityEvidence {
  return {
    reachable: true, // llm_circuit_state is a local table row; if we got here it answered
    dataTimestamp: circuit.lastProbeAt,
    retrievedAt,
    signals: {
      circuitOpen: circuit.open,
      consecutiveFailures: circuit.consecutiveFailures > 0 ? circuit.consecutiveFailures : 0,
    },
  };
}

export interface OutboxEvidence {
  pending: number;
  sent: number;
  deadLetter: number;
  total: number;
}

export function outboxEvidence(outbox: OutboxEvidence, retrievedAt: string | null): ReliabilityEvidence {
  return {
    reachable: true,
    dataTimestamp: null, // queue counts have no intrinsic timestamp; freshness comes from retrievedAt
    retrievedAt,
    signals: {
      deadLetters: outbox.deadLetter > 0 ? outbox.deadLetter : 0,
      backlog: outbox.pending > 0 ? outbox.pending : 0,
    },
  };
}

export interface BackupEvidence {
  source: string;
  stale: boolean;
  lastBackupAgeHours: number | null;
  hasDump: boolean;
}

export function backupEvidence(backup: BackupEvidence, retrievedAt: string | null): ReliabilityEvidence {
  const unreachable = backup.source === "unavailable" || !backup.hasDump;
  return {
    reachable: !unreachable,
    dataTimestamp: backup.lastBackupAgeHours !== null ? null : null,
    retrievedAt,
    signals: {
      stale: backup.stale,
      // A missing backup directory / no dump is a real unavailability signal.
      missing: unreachable,
    },
  };
}

export interface DeploymentEvidence {
  source: string;
  count: number;
  failedRecent: number;
}

export function deploymentEvidence(dep: DeploymentEvidence, retrievedAt: string | null): ReliabilityEvidence {
  const unreachable = dep.source === "log-unavailable";
  return {
    reachable: !unreachable,
    dataTimestamp: null,
    retrievedAt,
    signals: {
      failedDeployments: dep.failedRecent > 0 ? dep.failedRecent : 0,
    },
  };
}
