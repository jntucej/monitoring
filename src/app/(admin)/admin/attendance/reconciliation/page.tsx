"use client";
import React, { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ReconciliationDivergingBar } from "@/components/presence/infographics/RolePresenceSunburst";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { getAuthHeaders } from "@/lib/utils";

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
  { type: "VERIFIED", label: "Verified Present", color: "#10b981", href: "/admin/attendance/reconciliation?anomaly=" },
  { type: "ON_CAMPUS_BUNKING", label: "On-Campus Bunking", color: "#f59e0b", href: "/admin/attendance/reconciliation?anomaly=ON_CAMPUS_BUNKING" },
  { type: "PROXY_RISK", label: "Proxy Risk", color: "#dc2626", href: "/admin/attendance/reconciliation?anomaly=PROXY_RISK" },
  { type: "LATE_CHECKIN", label: "Late / Short Hours", color: "#f59e0b", href: "/admin/attendance/reconciliation?anomaly=LATE_CHECKIN" },
  { type: "UNCOVERED_POST", label: "Uncovered Post", color: "#dc2626", href: "/admin/attendance/reconciliation?anomaly=UNCOVERED_POST" },
];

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
    <div className="space-y-4">
      <ContextSituationBar
        roleLabel="Admin"
        contextLabel="Presence vs. Attendance Reconciliation"
        purpose="Anomaly center: bunking, proxy risk, short shifts, uncovered posts"
        why="Click any segment to open the filtered anomaly queue."
        statusSummary="Resolve, dismiss, or forward with full context."
      />
      <section className="rounded-xl border border-border bg-bg-elevated p-4">
        <h2 className="mb-3 text-sm font-semibold">Presence vs. attendance</h2>
        <ReconciliationDivergingBar segments={counts} />
      </section>
      {error && <div className="rounded-md border border-action-danger/40 bg-action-danger/10 p-3 text-sm">{error}</div>}
      <section className="rounded-xl border border-border bg-bg-elevated p-4">
        <h2 className="mb-3 text-sm font-semibold">
          Anomaly queue{anomalyFilter ? ` (${anomalyFilter})` : ""} {loading ? "— loading…" : `— ${rows.length} open`}
        </h2>
        {rows.length === 0 && !loading ? (
          <p className="text-sm text-text-muted">No open flags match this filter. Flags are raised automatically by the reconciliation evaluator.</p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="rounded px-1.5 py-0.5 text-xs font-semibold" style={{ background: r.anomaly_type === "PROXY_RISK" || r.anomaly_type === "UNCOVERED_POST" ? "#dc2626" : "#f59e0b", color: "#fff" }}>{r.anomaly_type}</span>
                <span className="font-mono tabular-nums text-xs text-text-muted">{r.flag_date}</span>
                <span>{r.candidate_type}</span>
                <span className="text-text-muted">{r.department_code ?? "—"}</span>
                <span className="rounded bg-bg-elevated px-1.5 py-0.5 text-xs">{r.severity}</span>
                <span className="rounded bg-bg-elevated px-1.5 py-0.5 text-xs">{r.status}</span>
                <span className="ml-auto flex gap-1">
                  <button type="button" disabled={busy === r.id} className="rounded-md border px-2 py-0.5 text-xs" onClick={() => void act(r.id, "resolve")}>Resolve</button>
                  <button type="button" disabled={busy === r.id} className="rounded-md border px-2 py-0.5 text-xs" onClick={() => void act(r.id, "dismiss")}>Dismiss</button>
                  <button type="button" disabled={busy === r.id} className="rounded-md border px-2 py-0.5 text-xs" onClick={() => void act(r.id, "forward")}>Forward</button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
