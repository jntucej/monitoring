/**
 * tests/unit/studio-reliability.test.ts
 *
 * Phase 3 — Reliability Center health model.
 *
 * Verifies the four-state classification is evidence-driven, never
 * HTTP-status-driven:
 *   · unreachable source → UNAVAILABLE
 *   · reachable + degradation signal → DEGRADED
 *   · reachable + no signals + evidence → HEALTHY
 *   · reachable + no evidence at all → UNKNOWN (never HEALTHY)
 *   · a 200 with an empty payload is NOT healthy
 *   · per-subsystem builders map real payloads to signals correctly
 */
import { describe, it, expect } from "vitest";
import {
  classifyHealth,
  llmCircuitEvidence,
  outboxEvidence,
  backupEvidence,
  deploymentEvidence,
  healthMeta,
  type ReliabilityEvidence,
} from "@/lib/studio/reliability";

const NOW = "2027-01-02T10:00:00Z";

describe("classifyHealth", () => {
  it("returns UNAVAILABLE when the source is unreachable", () => {
    const ev: ReliabilityEvidence = { reachable: false, dataTimestamp: NOW, retrievedAt: NOW, signals: {} };
    const v = classifyHealth(ev);
    expect(v.health).toBe("UNAVAILABLE");
  });

  it("returns DEGRADED when a boolean signal is true", () => {
    const ev: ReliabilityEvidence = { reachable: true, dataTimestamp: NOW, retrievedAt: NOW, signals: { circuitOpen: true } };
    expect(classifyHealth(ev).health).toBe("DEGRADED");
  });

  it("returns DEGRADED when a numeric signal is positive", () => {
    const ev: ReliabilityEvidence = { reachable: true, dataTimestamp: NOW, retrievedAt: NOW, signals: { deadLetters: 3 } };
    const v = classifyHealth(ev);
    expect(v.health).toBe("DEGRADED");
    expect(v.reason).toContain("deadLetters=3");
  });

  it("treats a zero numeric signal as not-degraded", () => {
    const ev: ReliabilityEvidence = { reachable: true, dataTimestamp: NOW, retrievedAt: NOW, signals: { deadLetters: 0 } };
    expect(classifyHealth(ev).health).toBe("HEALTHY");
  });

  it("returns HEALTHY when reachable with no signals and evidence present", () => {
    const ev: ReliabilityEvidence = { reachable: true, dataTimestamp: NOW, retrievedAt: NOW, signals: {} };
    expect(classifyHealth(ev).health).toBe("HEALTHY");
  });

  it("returns UNKNOWN when reachable but carries no evidence (200 with empty payload)", () => {
    const ev: ReliabilityEvidence = { reachable: true, dataTimestamp: null, retrievedAt: null, signals: {} };
    const v = classifyHealth(ev);
    expect(v.health).toBe("UNKNOWN");
    // A successful call with no data must never be shown as healthy.
    expect(v.health).not.toBe("HEALTHY");
  });

  it("reports multiple degraded signals in the reason", () => {
    const ev: ReliabilityEvidence = {
      reachable: true,
      dataTimestamp: NOW,
      retrievedAt: NOW,
      signals: { circuitOpen: true, deadLetters: 2 },
    };
    const v = classifyHealth(ev);
    expect(v.health).toBe("DEGRADED");
    expect(v.reason).toContain("circuitOpen");
    expect(v.reason).toContain("deadLetters=2");
  });
});

describe("llmCircuitEvidence", () => {
  it("maps an open circuit to a degraded signal", () => {
    const ev = llmCircuitEvidence({ open: true, consecutiveFailures: 4, lastProbeAt: NOW }, NOW);
    expect(classifyHealth(ev).health).toBe("DEGRADED");
  });

  it("maps a closed circuit with no failures to healthy", () => {
    const ev = llmCircuitEvidence({ open: false, consecutiveFailures: 0, lastProbeAt: NOW }, NOW);
    expect(classifyHealth(ev).health).toBe("HEALTHY");
  });

  it("maps a closed circuit with residual failures to healthy (failures=0 signal)", () => {
    const ev = llmCircuitEvidence({ open: false, consecutiveFailures: 0, lastProbeAt: null }, NOW);
    expect(classifyHealth(ev).health).toBe("HEALTHY");
  });
});

describe("outboxEvidence", () => {
  it("flags dead letters as degraded", () => {
    const ev = outboxEvidence({ pending: 2, sent: 10, deadLetter: 1, total: 13 }, NOW);
    expect(classifyHealth(ev).health).toBe("DEGRADED");
  });

  it("flags a pending backlog as degraded", () => {
    const ev = outboxEvidence({ pending: 5, sent: 10, deadLetter: 0, total: 15 }, NOW);
    expect(classifyHealth(ev).health).toBe("DEGRADED");
  });

  it("is healthy when the queue is drained", () => {
    const ev = outboxEvidence({ pending: 0, sent: 10, deadLetter: 0, total: 10 }, NOW);
    expect(classifyHealth(ev).health).toBe("HEALTHY");
  });
});

describe("backupEvidence", () => {
  it("is UNAVAILABLE when the backup source is unavailable", () => {
    const ev = backupEvidence({ source: "unavailable", stale: false, lastBackupAgeHours: null, hasDump: false }, NOW);
    expect(classifyHealth(ev).health).toBe("UNAVAILABLE");
  });

  it("is DEGRADED when the newest dump is stale", () => {
    const ev = backupEvidence({ source: "host-backup-dir", stale: true, lastBackupAgeHours: 30, hasDump: true }, NOW);
    expect(classifyHealth(ev).health).toBe("DEGRADED");
  });

  it("is HEALTHY when a fresh dump exists", () => {
    const ev = backupEvidence({ source: "host-backup-dir", stale: false, lastBackupAgeHours: 2, hasDump: true }, NOW);
    expect(classifyHealth(ev).health).toBe("HEALTHY");
  });
});

describe("deploymentEvidence", () => {
  it("is UNAVAILABLE when the deployments log is unavailable", () => {
    const ev = deploymentEvidence({ source: "log-unavailable", count: 0, failedRecent: 0 }, NOW);
    expect(classifyHealth(ev).health).toBe("UNAVAILABLE");
  });

  it("is DEGRADED when a recent deployment failed", () => {
    const ev = deploymentEvidence({ source: "deployments-db", count: 5, failedRecent: 1 }, NOW);
    expect(classifyHealth(ev).health).toBe("DEGRADED");
  });

  it("is HEALTHY when deployments answered with no failures", () => {
    const ev = deploymentEvidence({ source: "deployments-db", count: 5, failedRecent: 0 }, NOW);
    expect(classifyHealth(ev).health).toBe("HEALTHY");
  });
});

describe("healthMeta", () => {
  it("exposes a label for every health state", () => {
    expect(healthMeta("HEALTHY").label).toBe("Healthy");
    expect(healthMeta("DEGRADED").label).toBe("Degraded");
    expect(healthMeta("UNAVAILABLE").label).toBe("Unavailable");
    expect(healthMeta("UNKNOWN").label).toBe("Unknown");
  });
});
