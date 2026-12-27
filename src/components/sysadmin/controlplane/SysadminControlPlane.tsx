"use client";

import React, { useState, useCallback } from "react";
import { useControlPlaneData } from "./useControlPlaneData";
import { ThroughputChart, RadialGauge } from "./Charts";
import type { DlqRow, TelemetrySegment } from "./types";
import {
  Activity,
  Database,
  Cpu,
  Network,
  FileText,
  Plug,
  Server,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";

type SectionKey =
  | "overview"
  | "outbox"
  | "llm"
  | "topology"
  | "dlq"
  | "adapters"
  | "regulations"
  | "runtime";

const SECTIONS: Array<{
  id: SectionKey;
  label: string;
  icon: typeof Activity;
  description: string;
}> = [
  { id: "overview", label: "Overview", icon: Activity, description: "Kernel telemetry, LLM circuit & campus nodes" },
  { id: "outbox", label: "Outbox", icon: Database, description: "Pending, sent & dead-letter events" },
  { id: "llm", label: "LLM Circuit", icon: Cpu, description: "Circuit breaker state & runtime profiles" },
  { id: "topology", label: "Topology", icon: Network, description: "1-Click Topology & campus geofence" },
  { id: "dlq", label: "DLQ", icon: AlertTriangle, description: "Dead-letter queue events & replay" },
  { id: "adapters", label: "Adapters", icon: Plug, description: "Integration adapters" },
  { id: "regulations", label: "Regulations", icon: FileText, description: "Academic regulations (Custodian Read-Only)" },
  { id: "runtime", label: "Runtime", icon: Server, description: "Runtime profiles & circuit switches" },
];

export function SysadminControlPlane() {
  const {
    loading,
    error,
    refresh,
    state,
    catalog,
    telemetry,
    throughput,
    nodes,
    dlq,
    adapters,
    runtimeProfiles,
    regulations,
  } = useControlPlaneData();

  const [activeSection, setActiveSection] = useState<SectionKey>("overview");

  const handleReplay = useCallback(
    async (dlqId: string) => {
      const res = await fetch("/api/sysadmin/outbox/replay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "one", outboxId: dlqId }),
      });
      if (res.ok) refresh();
    },
    [refresh],
  );

  const outbox = state?.kernel?.outbox;
  const llmCircuit = state?.kernel?.llmCircuit;

  // ── Section renderers ────────────────────────────────────────────────

  const renderOverview = () => (
    <div className="space-y-4">
      {/* KPI Telemetry Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {telemetry.map((seg) => (
          <div
            key={seg.id}
            className={`rounded-xl border p-3 ${
              seg.status === "error"
                ? "border-red-500/30 bg-red-500/5"
                : seg.status === "warn"
                ? "border-amber-500/30 bg-amber-500/5"
                : "border-border bg-bg-surface"
            }`}
          >
            <div className="text-[11px] uppercase tracking-wider text-text-tertiary">{seg.label}</div>
            <div
              className={`mt-1 text-lg font-semibold tabular-nums ${
                seg.status === "error"
                  ? "text-red-600"
                  : seg.status === "warn"
                  ? "text-amber-600"
                  : "text-text-primary"
              }`}
            >
              {seg.value}
            </div>
            {seg.sublabel && <div className="text-[11px] text-text-tertiary">{seg.sublabel}</div>}
          </div>
        ))}
      </div>

      {/* Dual-Curve Throughput + LLM Circuit */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-border bg-bg-surface p-4 lg:col-span-2">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-medium text-text-primary">Agent / Kernel Throughput</h3>
            <span className="text-[11px] text-text-tertiary">{throughput.length} samples</span>
          </div>
          <ThroughputChart series={throughput} height={180} />
        </div>
        <div className="rounded-xl border border-border bg-bg-surface p-4">
          <h3 className="mb-2 text-sm font-medium text-text-primary">LLM Circuit</h3>
          <RadialGauge
            label="LLM Circuit"
            sublabel={llmCircuit?.open ? "Fast-Lookup Active" : "Normal Operation"}
            percent={llmCircuit?.open ? 100 : 0}
            display={llmCircuit?.open ? "OPEN" : "CLOSED"}
            tone={llmCircuit?.open ? "error" : "ok"}
          />
          {llmCircuit?.consecutiveFailures != null && (
            <div className="mt-2 text-[11px] text-text-tertiary">
              {llmCircuit.consecutiveFailures} consecutive failures
            </div>
          )}
        </div>
      </div>

      {/* Campus Nodes */}
      {nodes.length > 0 && (
        <div className="rounded-xl border border-border bg-bg-surface p-4">
          <h3 className="mb-3 text-sm font-medium text-text-primary">
            Campus Nodes ({nodes.length})
          </h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {nodes.map((node) => (
              <div
                key={node.code}
                className="rounded-lg border border-border bg-bg-surface p-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-text-primary">{node.name}</span>
                  {node.status === "unknown" ? (
                    <span className="text-[10px] text-text-tertiary">● NO LIVENESS DATA</span>
                  ) : (
                    <span
                      className={`text-[10px] ${
                        node.status === "online"
                          ? "text-emerald-600"
                          : node.status === "degraded"
                            ? "text-amber-600"
                            : "text-red-600"
                      }`}
                    >
                      ● {node.status.toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="mt-1 text-[11px] text-text-tertiary">
                  {node.metricLabel}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );

  const renderOutbox = () => (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        {(["pending", "sent", "deadLetter"] as const).map((k) => (
          <div key={k} className="rounded-xl border border-border bg-bg-surface p-3 text-center">
            <div className="text-[11px] uppercase tracking-wider text-text-tertiary">
              {k === "deadLetter" ? "DLQ Depth" : `Outbox ${k.charAt(0).toUpperCase()}${k.slice(1)}`}
            </div>
            <div className="mt-1 text-2xl font-bold tabular-nums text-text-primary">
              {outbox?.[k] ?? "—"}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  const renderLlm = () => (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-bg-surface p-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-medium text-text-primary">LLM Circuit Breaker</h3>
            <p className="text-[11px] text-text-tertiary">
              {llmCircuit?.open ? "Circuit OPEN — deterministic KB fallback active" : "Circuit CLOSED — normal operation"}
            </p>
          </div>
          <div
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              llmCircuit?.open
                ? "bg-red-500/10 text-red-600"
                : "bg-emerald-500/10 text-emerald-600"
            }`}
          >
            {llmCircuit?.open ? "OPEN" : "CLOSED"}
          </div>
        </div>
      </div>
    </div>
  );

  const renderTopology = () => (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-bg-surface p-4">
        <h3 className="mb-2 text-sm font-medium text-text-primary">
          1-Click Topology (SYSADMIN exclusive)
        </h3>
        <div className="flex flex-wrap gap-2">
          <button className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700">
            Add Course
          </button>
          <button className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700">
            Add Network
          </button>
          <button className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700">
            Rebuild Hierarchy
          </button>
        </div>
      </div>
    </div>
  );

  const renderDlq = () => (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-bg-surface p-4">
        <h3 className="mb-3 text-sm font-medium text-text-primary">
          Domain Outbox DLQ ({dlq.length})
        </h3>
        {dlq.length === 0 ? (
          <div className="py-6 text-center text-sm text-text-tertiary">
            No dead-letter events
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-left text-text-tertiary">
                  <th className="py-1.5 pr-3">Event</th>
                  <th className="py-1.5 pr-3">Attempts</th>
                  <th className="py-1.5 pr-3">Last Error</th>
                  <th className="py-1.5 pr-3">Created</th>
                  <th className="py-1.5" />
                </tr>
              </thead>
              <tbody>
                {dlq.map((row: DlqRow) => (
                  <tr key={row.id} className="border-b border-border/50">
                    <td className="py-1.5 pr-3 font-mono">{row.eventType}</td>
                    <td className="py-1.5 pr-3">{row.attempts}</td>
                    <td
                      className="max-w-48 truncate py-1.5 pr-3"
                      title={row.lastError ?? ""}
                    >
                      {row.lastError ?? "—"}
                    </td>
                    <td className="py-1.5 pr-3">
                      {new Date(row.createdAt).toLocaleDateString()}
                    </td>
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
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );

  const renderAdapters = () => (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-bg-surface p-4">
        <h3 className="mb-3 text-sm font-medium text-text-primary">
          Integration Adapters ({adapters.length})
        </h3>
        {adapters.length === 0 ? (
          <div className="py-4 text-center text-sm text-text-tertiary">
            No adapters configured
          </div>
        ) : (
          <div className="space-y-2">
            {adapters.map((a) => (
              <div
                key={a.adapterKey}
                className="flex items-center justify-between rounded-lg border border-border bg-bg-surface p-3"
              >
                <div>
                  <div className="text-xs font-medium text-text-primary">{a.adapterKey}</div>
                  <div className="text-[11px] text-text-tertiary">
                    {a.direction} · {a.status} · {a.transportKind}
                  </div>
                </div>
                <Plug className="h-4 w-4 text-text-tertiary" />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  const renderRegulations = () => (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-bg-surface p-4">
        <h3 className="mb-3 text-sm font-medium text-text-primary">
          Academic Regulations (Custodian Read-Only) ({regulations.length})
        </h3>
        {regulations.length === 0 ? (
          <div className="py-4 text-center text-sm text-text-tertiary">
            No active regulations
          </div>
        ) : (
          <div className="space-y-2">
            {regulations.map((r, i) => (
              <div
                key={i}
                className="flex items-center justify-between rounded-lg border border-border bg-bg-surface p-3"
              >
                <div>
                  <div className="text-xs font-medium text-text-primary">{r.code}</div>
                  <div className="text-[11px] text-text-tertiary">v{r.version} · {r.status}</div>
                </div>
                <FileText className="h-4 w-4 text-text-tertiary" />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  const renderRuntime = () => (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-bg-surface p-4">
        <h3 className="mb-3 text-sm font-medium text-text-primary">
          Runtime Profiles ({runtimeProfiles.length})
        </h3>
        {runtimeProfiles.length === 0 ? (
          <div className="py-4 text-center text-sm text-text-tertiary">
            No runtime profiles
          </div>
        ) : (
          <div className="space-y-2">
            {runtimeProfiles.map((p) => (
              <div
                key={p.profileKey}
                className="flex items-center justify-between rounded-lg border border-border bg-bg-surface p-3"
              >
                <div>
                  <div className="text-xs font-medium text-text-primary">{p.profileKey}</div>
                  <div className="text-[11px] text-text-tertiary">
                    v{p.version} · {p.status}
                  </div>
                </div>
                <Server className="h-4 w-4 text-text-tertiary" />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  const sectionRenderers: Record<SectionKey, () => React.JSX.Element> = {
    overview: renderOverview,
    outbox: renderOutbox,
    llm: renderLlm,
    topology: renderTopology,
    dlq: renderDlq,
    adapters: renderAdapters,
    regulations: renderRegulations,
    runtime: renderRuntime,
  };

  // ── Loading / error states ───────────────────────────────────────────

  if (loading) {
    return (
      <div className="flex min-h-64 items-center justify-center text-sm text-text-secondary">
        <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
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

  // ── Main layout ──────────────────────────────────────────────────────

  return (
    <div className="flex min-h-full flex-col">
      {/* ── Desktop sidebar (hidden on mobile) ── */}
      <aside className="hidden lg:block w-56 shrink-0 border-r border-border bg-bg-surface">
        <div className="sticky top-0 p-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-text-tertiary mb-3">
            Control Plane
          </h2>
          <nav className="space-y-1">
            {SECTIONS.map((s) => {
              const Icon = s.icon;
              const isActive = activeSection === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => setActiveSection(s.id)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                    isActive
                      ? "bg-blue-500/10 text-blue-600"
                      : "text-text-secondary hover:bg-bg-hover hover:text-text-primary"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{s.label}</span>
                  {s.id === "dlq" && dlq.length > 0 && (
                    <span className="ml-auto rounded-full bg-red-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-red-600">
                      {dlq.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>
      </aside>

      {/* ── Main content ── */}
      <div className="flex-1 p-4 sm:p-6">
        {/* Mobile section selector */}
        <div className="mb-4 lg:hidden">
          <select
            value={activeSection}
            onChange={(e) => setActiveSection(e.target.value as SectionKey)}
            className="w-full rounded-lg border border-border bg-bg-surface p-2.5 text-sm text-text-primary"
          >
            {SECTIONS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} — {s.description}
              </option>
            ))}
          </select>
        </div>

        {/* Section header */}
        <div className="mb-4">
          <h1 className="text-lg font-bold text-text-primary">
            {SECTIONS.find((s) => s.id === activeSection)?.label}
          </h1>
          <p className="text-xs text-text-tertiary">
            {SECTIONS.find((s) => s.id === activeSection)?.description}
          </p>
        </div>

        {/* Active section content */}
        {sectionRenderers[activeSection]()}
      </div>
    </div>
  );
}