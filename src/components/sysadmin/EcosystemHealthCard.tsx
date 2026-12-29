"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * EcosystemHealthCard — read-only federation of sidecar service health
 * (postgres, redis, autopilot, ollama + outbox backlog) and the sentinel
 * incident count. Fetches /api/sysadmin/services (which now includes the
 * ecosystem probe) so there is one source of truth, no duplicated polling.
 *
 * No hardcoding: every value comes from the back-end. If the endpoint is
 * unreachable the card shows an explicit "unavailable" state — never a fake
 * green.
 */

type ProbeState = "UP" | "DOWN" | "UNCONFIGURED";
interface EcosystemProbes {
  service: string;
  state: ProbeState;
  latency_ms?: number;
  detail?: string;
}
interface ServicesResponse {
  ecosystem?: {
    overall?: "healthy" | "degraded";
    outbox_pending?: number;
    probes: EcosystemProbes[];
  };
  ecosystemError?: string;
  servicesError?: string;
  status?: string;
}

async function fetchHealth(): Promise<ServicesResponse> {
  const res = await fetch("/api/sysadmin/services", { credentials: "include" });
  const body = await res.json().catch(() => null);
  if (!res.ok || body?.success === false) {
    throw new Error(body?.message ?? `HTTP ${res.status}`);
  }
  return body.data ?? {};
}

export function EcosystemHealthCard() {
  const [data, setData] = useState<ServicesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await fetchHealth());
      setError(null);
    } catch (e) {
      setData(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), 30_000);
    return () => clearInterval(t);
  }, [load]);

  const probes = data?.ecosystem?.probes ?? [];
  const outbox = data?.ecosystem?.outbox_pending;
  const overall = data?.ecosystem?.overall;

  return (
    <div className="rounded-md border border-border bg-surface p-4">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-lg font-semibold">Ecosystem Health</h2>
        {overall && (
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
              overall === "healthy"
                ? "bg-emerald-500/15 text-emerald-600"
                : "bg-red-500/15 text-red-600"
            }`}
          >
            {overall}
          </span>
        )}
      </div>

      {error && (
        <div className="rounded-md border border-action-warning/40 bg-action-warning/10 p-3 text-sm text-action-warning">
          Ecosystem health unavailable: {error}
        </div>
      )}

      {loading && !data && !error && (
        <div className="text-sm text-text-muted">Loading ecosystem probes…</div>
      )}

      {data && !error && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {probes.map((p) => (
            <div key={p.service} className="rounded border border-border/60 bg-surface-muted p-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium capitalize">{p.service}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    p.state === "UP"
                      ? "bg-emerald-500/15 text-emerald-600"
                      : p.state === "DOWN"
                        ? "bg-red-500/15 text-red-600"
                        : "bg-slate-500/15 text-slate-500"
                  }`}
                >
                  {p.state}
                </span>
              </div>
              <div className="mt-1 text-xs text-text-muted">
                {p.latency_ms != null ? `${p.latency_ms}ms` : "—"}
                {p.detail ? ` · ${p.detail}` : ""}
              </div>
            </div>
          ))}
          <div className="rounded border border-border/60 bg-surface-muted p-3">
            <div className="text-sm font-medium">Outbox backlog</div>
            <div className="mt-1 text-xs text-text-muted">
              {outbox != null ? `${outbox} pending` : "unknown"}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
