"use client";
import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ReconciliationDivergingBar } from "@/components/presence/infographics/RolePresenceSunburst";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { getAuthHeaders } from "@/lib/utils";
import { Loader2 } from "lucide-react";

interface FlagRow {
  id: string;
  person_id: string;
  candidate_type: string;
  department_code: string | null;
  flag_date: string;
  anomaly_type: string;
  severity: string;
  status: string;
  assigned_role: string | null;
  created_at: string;
}

const SEGMENTS = [
  { type: "VERIFIED", label: "Verified Present", color: "var(--action-success, #146C32)", href: "/admin/attendance/reconciliation?anomaly=" },
  { type: "ON_CAMPUS_BUNKING", label: "On-Campus Bunking", color: "var(--action-warning, #B45309)", href: "/admin/attendance/reconciliation?anomaly=ON_CAMPUS_BUNKING" },
  { type: "PROXY_RISK", label: "Proxy Risk", color: "var(--action-danger, #B91C1C)", href: "/admin/attendance/reconciliation?anomaly=PROXY_RISK" },
  { type: "LATE_CHECKIN", label: "Late / Short Hours", color: "var(--action-warning, #B45309)", href: "/admin/attendance/reconciliation?anomaly=LATE_CHECKIN" },
  { type: "UNCOVERED_POST", label: "Uncovered Post", color: "var(--action-danger, #B91C1C)", href: "/admin/attendance/reconciliation?anomaly=UNCOVERED_POST" },
];

const SEVERITY_TONES: Record<string, string> = {
  CRITICAL: "border-action-danger/25 bg-action-danger/10 text-action-danger",
  HIGH: "border-action-danger/25 bg-action-danger/10 text-action-danger",
  MEDIUM: "border-action-warning/25 bg-action-warning/10 text-action-warning",
  LOW: "border-border bg-bg-elevated text-text-muted",
};

export default function AdminReconciliationPage() {
  const params = useSearchParams();
  const anomalyFilter = params.get("anomaly") ?? "";
  const [rows, setRows] = useState<FlagRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = anomalyFilter ? `?anomaly=${encodeURIComponent(anomalyFilter)}` : "";
      const res = await fetch(`/api/reconciliation/anomalies${qs}`, { headers: getAuthHeaders() });
      const body = await res.json().catch(() => ({}));
      const data = body?.data ?? body;
      setRows(Array.isArray(data?.rows) ? data.rows : []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load anomalies");
    } finally {
      setLoading(false);
    }
  }, [anomalyFilter]);

  useEffect(() => { void load(); }, [load]);

  const act = async (id: string, action: "resolve" | "dismiss" | "forward") => {
    setBusy(id);
    try {
      const res = await fetch(`/api/reconciliation/anomalies/${id}/action`, {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action failed");
    } finally {
      setBusy(null);
    }
  };

  const counts = SEGMENTS.map((s) => ({
    ...s,
    count: s.type === "VERIFIED" ? rows.filter((r) => r.status === "RESOLVED").length : rows.filter((r) => r.anomaly_type === s.type).length,
  }));

  return (
    <div className="mx-auto w-full max-w-6xl min-w-0 space-y-4 px-4 py-5 sm:px-6 sm:py-6">
      <ContextSituationBar
        roleLabel="Admin"
        contextLabel="Presence vs. Attendance Reconciliation"
        purpose="Anomaly center: bunking, proxy risk, short shifts, uncovered posts"
        why="Click any segment to open the filtered anomaly queue."
        statusSummary="Resolve, dismiss, or forward with full context."
      />
      <section className="rounded-xl border border-border bg-bg-surface p-4">
        <h2 className="mb-3 text-sm font-semibold text-text-primary">Presence vs. attendance</h2>
        <div className="overflow-x-auto">
          <ReconciliationDivergingBar segments={counts} />
        </div>
      </section>
      {error && (
        <div role="alert" className="rounded-xl border border-action-danger/40 bg-action-danger/10 p-3 text-sm text-action-danger">
          {error}
        </div>
      )}
      <section className="surface-card min-w-0 bg-bg-surface p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-text-primary">
            Anomaly queue{anomalyFilter ? ` (${anomalyFilter})` : ""}
          </h2>
          <span className="inline-flex items-center gap-1.5 text-xs text-text-muted" role="status">
            {loading && <Loader2 className="size-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {loading ? "Loading…" : `${rows.length} open`}
          </span>
        </div>
        {rows.length === 0 && !loading ? (
          <p className="text-sm text-text-muted">No open flags match this filter. Flags are raised automatically by the reconciliation evaluator.</p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((r) => {
              const danger = r.anomaly_type === "PROXY_RISK" || r.anomaly_type === "UNCOVERED_POST";
              return (
                <li key={r.id} className="flex flex-col gap-2 py-3 text-sm sm:flex-row sm:flex-wrap sm:items-center">
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex shrink-0 rounded-full border px-2 py-0.5 text-xs font-semibold ${
                        danger
                          ? "border-action-danger/25 bg-action-danger/10 text-action-danger"
                          : "border-action-warning/25 bg-action-warning/10 text-action-warning"
                      }`}
                    >
                      {r.anomaly_type}
                    </span>
                    <span className="font-mono text-xs tabular-nums text-text-muted">{r.flag_date}</span>
                    <span className="text-text-secondary">{r.candidate_type}</span>
                    <span className="text-text-muted">{r.department_code ?? "—"}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${SEVERITY_TONES[r.severity] ?? "border-border bg-bg-elevated text-text-muted"}`}>
                      {r.severity}
                    </span>
                    <span className="rounded-full border border-border bg-bg-elevated px-2 py-0.5 text-[10px] font-semibold uppercase text-text-muted">
                      {r.status}
                    </span>
                  </div>
                  <span className="flex gap-1.5 sm:ml-auto">
                    {(["resolve", "dismiss", "forward"] as const).map((action) => (
                      <button
                        key={action}
                        type="button"
                        disabled={busy === r.id}
                        className="min-h-11 flex-1 rounded-lg border border-border bg-bg-surface px-3 text-xs font-semibold capitalize text-text-primary hover:bg-bg-elevated disabled:cursor-not-allowed disabled:opacity-50 sm:min-h-9 sm:flex-none"
                        onClick={() => void act(r.id, action)}
                      >
                        {action}
                      </button>
                    ))}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
