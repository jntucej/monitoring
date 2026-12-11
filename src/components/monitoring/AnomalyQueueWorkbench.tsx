"use client";
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { useRouter } from "next/navigation";

interface AnomalyRow {
  id: string;
  person_id: string;
  person_name: string;
  anomaly_type: string;
  severity: string;
  status: string;
  assigned_role: string;
  created_at: string;
}

interface Summary {
  critical: number;
  high: number;
  medium: number;
  low: number;
}

/**
 * Click-to-navigate Anomaly Queue Workbench.
 * - Top: ReconciliationDivergingBar (severity summary, click to filter).
 * - Body: severity-sorted queue with Resolve / Auto-Heal / Forward / Dismiss
 *         on each row + drill-down to /movements/[person_id].
 */
export function AnomalyQueueWorkbench({ initialType }: { initialType?: string }) {
  const router = useRouter();
  const [rows, setRows] = useState<AnomalyRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState(initialType ?? "");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ status: "OPEN" });
      if (typeFilter) qs.set("type", typeFilter);
      const res = await fetch(`/api/anomalies?${qs.toString()}`, { headers: getAuthHeaders() });
      const body = await res.json().catch(() => ({}));
      const data = body?.data ?? body;
      setRows(Array.isArray(data?.rows) ? data.rows : []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "load failed");
    } finally {
      setLoading(false);
    }
  }, [typeFilter]);

  useEffect(() => { void load(); }, [load]);

  const summary: Summary = {
    critical: rows.filter((r) => r.severity === "CRITICAL").length,
    high: rows.filter((r) => r.severity === "HIGH").length,
    medium: rows.filter((r) => r.severity === "MEDIUM").length,
    low: rows.filter((r) => r.severity === "LOW").length,
  };

  const act = async (id: string, action: string, note?: string) => {
    const res = await fetch(`/api/anomalies/${encodeURIComponent(id)}/action`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ action, note }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body?.error ?? "action failed");
      return;
    }
    await load();
  };

  const types = Array.from(new Set(rows.map((r) => r.anomaly_type)));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {(
          [
            ["critical", "CRITICAL", "bg-rose-500/20 text-rose-400"],
            ["high", "HIGH", "bg-amber-500/20 text-amber-400"],
            ["medium", "MEDIUM", "bg-sky-500/20 text-sky-400"],
            ["low", "LOW", "bg-slate-500/20 text-slate-400"],
          ] as const
        ).map(([key, label, cls]) => (
          <button
            key={key}
            type="button"
            onClick={() => router.push(`/admin/anomalies?severity=${key.toUpperCase()}`)}
            className={`rounded-md px-3 py-2 text-left ${cls} border border-border`}
          >
            <div className="text-lg font-bold tabular-nums">{summary[key]}</div>
            <div className="text-xs">{label}</div>
          </button>
        ))}
      </div>

      {types.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {types.map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t === typeFilter ? "" : t)}
              className={`rounded-full border px-2 py-0.5 text-xs ${
                t === typeFilter ? "border-action-primary bg-action-primary/10" : "border-border"
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      )}

      {error && <div className="rounded-md border border-action-danger/40 bg-action-danger/10 p-2 text-sm">{error}</div>}
      {loading ? <p className="text-sm text-text-muted">Loading anomalies…</p> : null}
      {!loading && rows.length === 0 ? (
        <p className="text-sm text-text-muted">No open anomalies. All clear.</p>
      ) : null}

      <ul className="divide-y divide-border">
        {rows.slice(0, 50).map((r) => (
          <li key={r.id} className="py-3">
            <div className="flex flex-wrap items-start gap-3">
              <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${
                r.severity === "CRITICAL" ? "bg-rose-500/20 text-rose-400"
                : r.severity === "HIGH" ? "bg-amber-500/20 text-amber-400"
                : "bg-slate-500/20 text-slate-400"
              }`}>{r.severity}</span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-2">
                  <span className="text-sm font-semibold">{r.anomaly_type}</span>
                  <button
                    type="button"
                    onClick={() => router.push(`/movements/${encodeURIComponent(r.person_id)}`)}
                    className="text-xs text-action-primary hover:underline"
                  >
                    {r.person_name}
                  </button>
                </div>
                <div className="mt-1 text-xs text-text-muted">
                  {new Date(r.created_at).toLocaleString()}
                  {r.assigned_role ? ` · assigned: ${r.assigned_role}` : ""}
                </div>
              </div>
              <div className="flex shrink-0 gap-1">
                <button type="button" onClick={() => void act(r.id, "RESOLVE", "resolved from queue")} className="rounded-md border px-2 py-0.5 text-xs">Resolve</button>
                <button type="button" onClick={() => void act(r.id, "AUTO_HEAL", "auto-heal")} className="rounded-md border px-2 py-0.5 text-xs">Auto-Heal</button>
                <button type="button" onClick={() => void act(r.id, "FORWARD", "forwarded")} className="rounded-md border px-2 py-0.5 text-xs">Forward</button>
                <button type="button" onClick={() => void act(r.id, "DISMISS", "dismissed")} className="rounded-md border px-2 py-0.5 text-xs">Dismiss</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
