"use client";

import { useState, useCallback } from "react";
import { useControlPlaneData } from "./useControlPlaneData";
import { ThroughputChart, RadialGauge } from "./Charts";
import type { DlqRow, TelemetrySegment } from "./types";

/**
 * SysAdmin Control Plane — the composed DevOps workbench.
 * All data is live from /api/config/catalog + /api/sysadmin/state.
 * Zero hardcoded values.
 */
export function SysadminControlPlane() {
  const {
    loading, error, refresh,
    state, catalog,
    telemetry, throughput, nodes,
    dlq, adapters, runtimeProfiles, regulations,
  } = useControlPlaneData();

  const handleReplay = useCallback(async (dlqId: string) => {
    const res = await fetch("/api/sysadmin/outbox/replay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode: "one", outboxId: dlqId }),
    });
    if (res.ok) refresh();
  }, [refresh]);

  const outbox = state?.kernel?.outbox;
  const llmCircuit = state?.kernel?.llmCircuit;

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center text-sm text-text-secondary">
        Loading control plane…
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-64 items-center justify-center text-sm text-danger">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-6 p-4">
      {/* KPI Telemetry Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {telemetry.map((seg) => (
          <div key={seg.id} className="rounded-lg border border-border bg-bg-surface p-3">
            <div className="text-xs text-text-tertiary">{seg.label}</div>
            <div
              className={`mt-1 text-lg font-semibold ${
                seg.status === "error" ? "text-danger" :
                seg.status === "warn" ? "text-warning" :
                "text-text-primary"
              }`}
            >
              {seg.value}
            </div>
            {seg.sublabel && (
              <div className="text-xs text-text-tertiary">{seg.sublabel}</div>
            )}
          </div>
        ))}
      </div>

      {/* Dual-Curve Throughput + LLM Circuit */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2 rounded-lg border border-border bg-bg-surface p-4">
          <h3 className="mb-2 text-sm font-medium text-text-primary">
            Agent / Kernel Throughput
          </h3>
          <ThroughputChart series={throughput} height={200} />
        </div>
        <div className="rounded-lg border border-border bg-bg-surface p-4">
          <h3 className="mb-2 text-sm font-medium text-text-primary">
            LLM Circuit
          </h3>
          <RadialGauge
            percent={llmCircuit?.open ? 100 : 0}
            display={llmCircuit?.open ? "OPEN" : "CLOSED"}
            tone={llmCircuit?.open ? "error" : "ok"}
            label={llmCircuit?.open ? "Circuit Open" : "Circuit Closed"}
            sublabel={
              llmCircuit?.lastProbeAt
                ? `last probe ${new Date(llmCircuit.lastProbeAt).toLocaleTimeString()}`
                : "no probe yet"
            }
          />
          {llmCircuit?.open && (
            <p className="mt-2 text-xs text-warning">
              @agent → deterministic KB lookup (fast-lookup mode)
            </p>
          )}
        </div>
      </div>

      {/* Campus Nodes Radial Gauges */}
      <div className="rounded-lg border border-border bg-bg-surface p-4">
        <h3 className="mb-3 text-sm font-medium text-text-primary">
          Campus Nodes & H0201 Hub
        </h3>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {(nodes ?? []).slice(0, 10).map((node: any) => (
            <div key={node.code} className="text-center">
              <RadialGauge
                percent={
                  node.status === "online" ? 100 :
                  node.status === "degraded" ? 50 : 0
                }
                display={node.status === "online" ? "ONLINE" :
                  node.status === "degraded" ? "DEGRADED" : "OFFLINE"}
                tone={
                  node.status === "online" ? "ok" :
                  node.status === "degraded" ? "warn" : "error"
                }
                label={node.name}
                sublabel={`${node.metricLabel}: ${node.metricValue}`}
              />
            </div>
          ))}
          {(nodes ?? []).length === 0 && (
            <p className="col-span-full text-center text-xs text-text-tertiary">
              No campus nodes configured
            </p>
          )}
        </div>
      </div>

      {/* Filterable DLQ with 1-Click Replay */}
      <div className="rounded-lg border border-border bg-bg-surface p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-medium text-text-primary">
            Domain Outbox DLQ ({outbox?.deadLetter ?? 0})
          </h3>
          <div className="flex gap-2 text-xs text-text-tertiary">
            <span>{outbox?.pending ?? 0} pending</span>
            <span>{outbox?.sent ?? 0} sent</span>
            <span>{outbox?.deadLetter ?? 0} dead</span>
          </div>
        </div>
        <div className="max-h-64 overflow-y-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border text-left text-text-tertiary">
                <th className="py-1 pr-2">Event</th>
                <th className="py-1 pr-2">Attempts</th>
                <th className="py-1 pr-2">Last Error</th>
                <th className="py-1 pr-2">Created</th>
                <th className="py-1" />
              </tr>
            </thead>
            <tbody>
              {dlq.map((row: DlqRow) => (
                <tr key={row.id} className="border-b border-border/50">
                  <td className="py-1.5 pr-2 font-mono">{row.eventType}</td>
                  <td className="py-1.5 pr-2">{row.attempts}</td>
                  <td className="max-w-48 truncate py-1.5 pr-2" title={row.lastError ?? ""}>
                    {row.lastError ?? "—"}
                  </td>
                  <td className="py-1.5 pr-2">{new Date(row.createdAt).toLocaleDateString()}</td>
                  <td className="py-1.5">
                    <button
                      onClick={() => handleReplay(row.id)}
                      className="rounded bg-blue-600 px-2 py-0.5 text-white hover:bg-blue-700"
                    >
                      Replay
                    </button>
                  </td>
                </tr>
              ))}
              {dlq.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-text-tertiary">
                    No dead-letter events
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Runtime Profiles & LLM Circuit Switches */}
      <div className="rounded-lg border border-border bg-bg-surface p-4">
        <h3 className="mb-3 text-sm font-medium text-text-primary">
          Runtime Profiles & Circuit
        </h3>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {runtimeProfiles.map((rp) => (
            <div key={rp.profileKey} className="flex items-center justify-between rounded border border-border p-2">
              <div>
                <div className="font-mono text-xs">{rp.profileKey}</div>
                <div className="text-xs text-text-tertiary">
                  v{rp.version} · {rp.status}
                </div>
              </div>
              <pre className="max-w-48 overflow-hidden text-xs text-text-tertiary">
                {JSON.stringify(rp.configJson, null, 0)?.slice(0, 120)}
              </pre>
            </div>
          ))}
        </div>
      </div>

      {/* 1-Click Topology */}
      <div className="rounded-lg border border-border bg-bg-surface p-4">
        <h3 className="mb-3 text-sm font-medium text-text-primary">
          1-Click Topology <span className="text-xs text-text-tertiary">(SYSADMIN exclusive)</span>
        </h3>
        <div className="flex flex-wrap gap-2">
          {["add_course", "add_network", "rebuild_hierarchy"].map((action) => (
            <button
              key={action}
              onClick={async () => {
                const res = await fetch("/api/sysadmin/topology", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ action }),
                });
                if (res.ok) refresh();
              }}
              className="rounded border border-border bg-bg-base px-3 py-1.5 text-xs hover:border-blue-500"
            >
              {action.replace("_", " ")}
            </button>
          ))}
        </div>
      </div>

      {/* Integration Adapters */}
      <div className="rounded-lg border border-border bg-bg-surface p-4">
        <h3 className="mb-3 text-sm font-medium text-text-primary">
          Integration Adapters
        </h3>
        <div className="space-y-2">
          {adapters.map((ad) => (
            <div key={ad.adapterKey} className="flex items-center justify-between rounded border border-border p-2">
              <div>
                <span className="font-mono text-xs">{ad.adapterKey}</span>
                <span className="ml-2 text-xs text-text-tertiary">{ad.direction}</span>
              </div>
              <span
                className={`rounded px-1.5 py-0.5 text-xs ${
                  ad.status === "active" ? "bg-green-100 text-green-800" :
                  ad.status === "degraded" ? "bg-yellow-100 text-yellow-800" :
                  "bg-gray-100 text-gray-600"
                }`}
              >
                {ad.status}
              </span>
            </div>
          ))}
          {adapters.length === 0 && (
            <p className="text-xs text-text-tertiary">No adapters configured</p>
          )}
        </div>
      </div>

      {/* Custodian Regulations Read-Only */}
      <div className="rounded-lg border border-border bg-bg-surface p-4">
        <h3 className="mb-3 text-sm font-medium text-text-primary">
          Academic Regulations (Custodian Read-Only)
        </h3>
        <div className="space-y-2">
          {regulations.map((reg) => (
            <div key={reg.code} className="flex items-center justify-between rounded border border-border p-2">
              <span className="font-mono text-xs">{reg.code} v{reg.version}</span>
              <span className="rounded bg-gray-100 px-1.5 py-0.5 text-xs text-gray-600">
                {reg.status}
              </span>
            </div>
          ))}
          {regulations.length === 0 && (
            <p className="text-xs text-text-tertiary">No active regulations</p>
          )}
        </div>
      </div>
    </div>
  );
}
