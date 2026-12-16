"use client";

import {
  Cpu,
  Database,
  Activity,
  Clock,
  Globe,
  Zap,
  RefreshCw,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { cejosAdapter } from "@/lib/cejos/api";
import { CejosSpinner, ErrorNotice, MockNotice } from "@/components/cejos/common/Feedback";

/*
 * In mock mode these cards show clearly-labelled fixture data (the source CEJ
 * page's static values). In live mode they hit real sysadmin endpoints —
 * `/api/sysadmin/autopilot?action=health` and `?action=outbox-pending` — and
 * surface an explicit "not available" state instead of inventing numbers.
 */

const fixtureServices = [
  {
    name: "AUTOPILOT API",
    health: "healthy" as const,
    detail: "Axum · 4 workers",
  },
  {
    name: "Model Gateway",
    health: "healthy" as const,
    detail: "OmniRoute · task-based routing",
  },
  {
    name: "PostgreSQL",
    health: "healthy" as const,
    detail: "Per-tenant RLS isolated",
  },
  {
    name: "Worker Runtime",
    health: "degraded" as const,
    detail: "6/8 workers active",
  },
];

const fixtureResources = [
  { label: "CPU", value: 72, color: "bg-teal" },
  { label: "Memory", value: 54, color: "bg-violet" },
  { label: "Disk", value: 38, color: "bg-blue" },
  { label: "Network I/O", value: 41, color: "bg-amber" },
];

const fixtureModels = [
  { model: "llama-7b-v2", p50: "1.8s", p95: "4.2s", throughput: "42 tok/s", active: 3 },
  { model: "llama-13b-v1", p50: "3.4s", p95: "7.1s", throughput: "18 tok/s", active: 1 },
];

function UnavailablePanel({ title, note }: { title: string; note: string }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-4">
      <p className="text-xs font-medium text-foreground">{title}</p>
      <p className="text-[11px] text-muted mt-1">{note}</p>
    </div>
  );
}

export default function InfrastructureWorkspace() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [health, setHealth] = useState<Record<string, unknown> | null>(null);
  const [outbox, setOutbox] = useState<Record<string, unknown> | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // In live mode pull real endpoint responses. In mock mode there is no
      // adapter call for infra; show fixture data and mark it as such.
      if (cejosAdapter.mode === "live") {
        const base = "/api/sysadmin/autopilot";
        const [hRes, oRes] = await Promise.allSettled([
          fetch(`${base}?action=health`, { credentials: "include" }).then((r) =>
            r.json()
          ),
          fetch(`${base}?action=outbox-pending`, { credentials: "include" }).then(
            (r) => r.json()
          ),
        ]);
        setHealth(
          hRes.status === "fulfilled" && hRes.value?.data ? hRes.value.data : null
        );
        setOutbox(
          oRes.status === "fulfilled" && oRes.value?.data ? oRes.value.data : null
        );
      }
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const isLive = cejosAdapter.mode === "live";

  return (
    <div className="flex-1 overflow-y-auto p-5">
      {isLive ? (
        <div className="mb-4 rounded-lg border border-emerald/20 bg-emerald/5 px-3 py-2 text-[11px] text-foreground/70">
          Live mode: service health and outbox backlog come from the AUTOPILOT
          control plane. Panels without a backing endpoint show an explicit
          not-available state instead of invented numbers.
        </div>
      ) : (
        <MockNotice>
          Infrastructure panels are fixture data. Live telemetry is only shown
          where a real endpoint exists.
        </MockNotice>
      )}

      <div className="mb-5 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-foreground">Infrastructure</h1>
          <p className="text-xs text-muted mt-0.5">
            Runtime health, model telemetry and resource utilization
          </p>
        </div>
        <button
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-2 px-2.5 py-1.5 text-[11px] text-muted hover:text-foreground"
        >
          <RefreshCw className="size-3" />
          Refresh
        </button>
      </div>

      {loading ? (
        <CejosSpinner label="Loading infrastructure…" />
      ) : error ? (
        <ErrorNotice error={error} onRetry={() => void load()} />
      ) : isLive ? (
        <div className="space-y-6">
          {/* Service health */}
          <div>
            <p className="text-[10px] text-muted uppercase tracking-wider mb-3">
              Service Health
            </p>
            {health ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-xl border border-emerald/20 bg-emerald/5 p-4">
                  <div className="flex items-center gap-2 mb-1">
                    <Globe className="size-3.5 text-emerald" />
                    <span className="text-sm font-medium text-foreground">
                      AUTOPILOT Control Plane
                    </span>
                  </div>
                  <p className="text-[11px] text-foreground/70 font-mono">
                    {String(health.status ?? health.service ?? "reachable")}
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-surface p-4">
                  <div className="flex items-center gap-2 mb-1">
                    <Database className="size-3.5 text-teal" />
                    <span className="text-sm font-medium text-foreground">
                      Outbox Backlog
                    </span>
                  </div>
                  <p className="text-[11px] text-foreground/70 font-mono">
                    {outbox ? `pending_outbox: ${String(outbox.pending_outbox ?? 0)}` : "unavailable"}
                  </p>
                </div>
              </div>
            ) : (
              <UnavailablePanel
                title="Service health"
                note="The AUTOPILOT control plane did not return a health payload. This is shown as explicitly unavailable rather than a fabricated value."
              />
            )}
          </div>

          {/* Resource / model telemetry — no live endpoint exists yet */}
          <div>
            <p className="text-[10px] text-muted uppercase tracking-wider mb-3">
              Resource Utilization
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <UnavailablePanel
                title="System resources"
                note="CPU / memory / disk / network telemetry is not exposed by the control plane yet."
              />
              <UnavailablePanel
                title="Model telemetry"
                note="Per-model p50/p95/throughput is not exposed by the control plane yet."
              />
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Service health (fixture) */}
          <div className="mb-6">
            <p className="text-[10px] text-muted uppercase tracking-wider mb-3">
              Service Health
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              {fixtureServices.map((s) => (
                <div
                  key={s.name}
                  className={`rounded-xl border p-4 ${
                    s.health === "degraded"
                      ? "border-amber/20 bg-amber/5"
                      : "border-border bg-surface"
                  }`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`size-2 rounded-full ${
                          s.health === "healthy"
                            ? "bg-emerald animate-pulse-dot"
                            : "bg-amber"
                        }`}
                      />
                      <span className="text-sm font-medium text-foreground">
                        {s.name}
                      </span>
                    </div>
                    <span
                      className={`text-[10px] font-medium ${
                        s.health === "healthy" ? "text-emerald" : "text-amber"
                      }`}
                    >
                      {s.health.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-[10px] text-muted">{s.detail}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Resource usage (fixture) */}
          <div className="mb-6">
            <p className="text-[10px] text-muted uppercase tracking-wider mb-3">
              Resource Utilization
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-xl border border-border bg-surface p-5">
                <div className="flex items-center gap-2 mb-4">
                  <Cpu className="size-4 text-teal" />
                  <h3 className="text-sm font-semibold text-foreground">
                    System Resources
                  </h3>
                </div>
                <div className="space-y-4">
                  {fixtureResources.map((r) => (
                    <div key={r.label}>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-xs text-foreground/80">{r.label}</span>
                        <span className="text-[10px] text-muted">
                          {r.value}% observed
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-background overflow-hidden">
                        <div
                          className={`h-full rounded-full ${r.color} transition-all`}
                          style={{ width: `${r.value}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-border bg-surface p-5">
                <div className="flex items-center gap-2 mb-4">
                  <Zap className="size-4 text-violet" />
                  <h3 className="text-sm font-semibold text-foreground">
                    Model Telemetry
                  </h3>
                </div>
                <div className="space-y-3">
                  {fixtureModels.map((m) => (
                    <div
                      key={m.model}
                      className="rounded-lg bg-background border border-border p-3"
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-mono text-xs text-foreground">
                          {m.model}
                        </span>
                        <span className="text-[10px] text-muted">
                          {m.active} active
                        </span>
                      </div>
                      <div className="flex items-center gap-4 text-[10px] text-muted">
                        <span>
                          p50:{" "}
                          <span className="text-foreground/80 font-mono">{m.p50}</span>
                        </span>
                        <span>
                          p95:{" "}
                          <span className="text-foreground/80 font-mono">{m.p95}</span>
                        </span>
                        <span>{m.throughput}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Queue & connections (fixture) */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-border bg-surface p-4">
              <div className="flex items-center gap-2 mb-1">
                <Clock className="size-3.5 text-muted" />
                <span className="text-[10px] text-muted uppercase tracking-wider">
                  Queue Depth
                </span>
              </div>
              <p className="text-lg font-bold text-foreground font-mono">3</p>
              <p className="text-[10px] text-muted">tasks pending · max 50</p>
            </div>
            <div className="rounded-xl border border-border bg-surface p-4">
              <div className="flex items-center gap-2 mb-1">
                <Database className="size-3.5 text-muted" />
                <span className="text-[10px] text-muted uppercase tracking-wider">
                  DB Connections
                </span>
              </div>
              <p className="text-lg font-bold text-foreground font-mono">
                83 / 100
              </p>
              <p className="text-[10px] text-muted">pool utilization</p>
            </div>
            <div className="rounded-xl border border-border bg-surface p-4">
              <div className="flex items-center gap-2 mb-1">
                <Activity className="size-3.5 text-muted" />
                <span className="text-[10px] text-muted uppercase tracking-wider">
                  Error Rate
                </span>
              </div>
              <p className="text-lg font-bold text-emerald font-mono">0.12%</p>
              <p className="text-[10px] text-muted">last 1h · threshold 1%</p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
