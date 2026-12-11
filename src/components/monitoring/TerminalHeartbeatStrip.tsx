"use client";
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";

interface HbRow {
  device_id: string;
  gate_id: string | null;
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
    }
  }, []);

  useEffect(() => {
    void load();
    const t = window.setInterval(load, 30_000);
    return () => window.clearInterval(t);
  }, [load]);

  if (error) {
    return <div className="text-xs text-action-danger">Heartbeats unavailable: {error}</div>;
  }
  if (!summary || summary.total === 0) {
    return <div className="text-xs text-text-muted">No terminal heartbeats reported yet.</div>;
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2 text-xs">
        <span className="rounded-md bg-emerald-500/20 px-2 py-0.5 text-emerald-400">ONLINE {summary.online}</span>
        <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-amber-400">DEGRADED {summary.degraded}</span>
        <span className="rounded-md bg-rose-500/20 px-2 py-0.5 text-rose-400">OFFLINE {summary.offline}</span>
        <button type="button" onClick={() => void load()} className="ml-auto rounded-md border px-2 py-0.5">Refresh</button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {rows.slice(0, 24).map((t) => (
          <div
            key={t.device_id}
            className={`rounded-md border p-2 text-xs ${
              t.is_offline ? "border-rose-400/40 bg-rose-500/10" : "border-border bg-bg-elevated"
            }`}
          >
            <div className="font-mono text-[11px]">{t.device_id}</div>
            <div className="mt-1 flex items-center gap-1">
              <span className={`h-2 w-2 rounded-full ${
                t.status === "ONLINE" ? "bg-emerald-400" : t.status === "DEGRADED" ? "bg-amber-400" : "bg-rose-400"
              }`} aria-hidden />
              <span>{t.status}</span>
            </div>
            <div className="mt-1 text-text-muted">{t.age_minutes}m ago · buf {t.offline_buffer_depth}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
