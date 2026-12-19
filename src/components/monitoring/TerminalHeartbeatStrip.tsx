"use client";
import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { getAuthHeaders, cn } from "@/lib/utils";

interface HbRow {
  device_id: string;
  location_id: string | null;
  status: string;
  last_seen_at: string;
  offline_buffer_depth: number;
  age_minutes: number;
  is_offline: boolean;
}
interface HbSummary { online: number; degraded: number; offline: number; total: number; }

/** Live H0201 terminal heartbeat strip. */
export function TerminalHeartbeatStrip() {
  const [rows, setRows] = useState<HbRow[]>([]);
  const [summary, setSummary] = useState<HbSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/monitoring/heartbeats", { headers: getAuthHeaders() });
      const body = await res.json().catch(() => ({}));
      const data = body?.data ?? body;
      setRows(Array.isArray(data?.rows) ? data.rows : []);
      setSummary(data?.summary ?? null);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "load failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const t = window.setInterval(load, 30_000);
    return () => window.clearInterval(t);
  }, [load]);

  if (loading && !summary) {
    return <div className="text-xs text-text-muted">Loading terminal heartbeats…</div>;
  }
  if (error) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-action-danger/25 bg-action-danger/10 px-3 py-2 text-xs text-action-danger">
        <span>Heartbeats unavailable: {error}</span>
        <button type="button" onClick={() => void load()} className="font-semibold underline">
          Retry
        </button>
      </div>
    );
  }
  if (!summary || summary.total === 0) {
    return <div className="text-xs text-text-muted">No terminal heartbeats reported yet.</div>;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-md border border-action-success/20 bg-action-success/10 px-2 py-1 font-semibold text-action-success">
          ONLINE {summary.online}
        </span>
        <span className="rounded-md border border-action-warning/20 bg-action-warning/10 px-2 py-1 font-semibold text-action-warning">
          DEGRADED {summary.degraded}
        </span>
        <span className="rounded-md border border-action-danger/20 bg-action-danger/10 px-2 py-1 font-semibold text-action-danger">
          OFFLINE {summary.offline}
        </span>
        <button
          type="button"
          onClick={() => void load()}
          className="ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-2.5 py-1 text-xs font-medium text-text-secondary hover:bg-bg-elevated"
        >
          <RefreshCw className="size-3.5" aria-hidden="true" />
          Refresh
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {rows.slice(0, 24).map((t) => (
          <div
            key={t.device_id}
            className={cn(
              "min-w-0 rounded-lg border p-2.5 text-xs",
              t.is_offline
                ? "border-action-danger/30 bg-action-danger/10"
                : "border-border bg-bg-elevated"
            )}
          >
            <div className="truncate font-mono text-[11px] font-semibold text-text-primary">
              {t.device_id}
            </div>
            <div className="mt-1 flex items-center gap-1.5">
              <span
                className={cn(
                  "size-2 shrink-0 rounded-full",
                  t.status === "ONLINE"
                    ? "bg-action-success"
                    : t.status === "DEGRADED"
                      ? "bg-action-warning"
                      : "bg-action-danger"
                )}
                aria-hidden="true"
              />
              <span className="truncate font-medium text-text-secondary">{t.status}</span>
            </div>
            <div className="mt-1 truncate text-text-muted">
              {t.age_minutes}m ago · buf {t.offline_buffer_depth}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
