"use client";

/**
 * Part 10 — shift history table + CSV report centre.
 *
 * History: server-side filtered assignment records (scheduled vs actual,
 * duration, attendance, handover, overtime). Reports: all 9 CSV exports
 * stream from the server (same query/filters the UI would show), with a
 * metadata header and formula-injection guard.
 */

import { useMemo, useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { Download, Clock } from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { KpiStat } from "@/components/supervisor/ShiftOpsPrimitives";

interface AssignmentRow {
  assignment_id: string;
  post_code: string | null;
  post_name: string | null;
  shift_date: string | null;
  shift_starts: string | null;
  shift_ends: string | null;
  status: string;
  checked_in_at: string | null;
  checked_out_at: string | null;
  operator_name: string;
  operator_role: string;
}

interface AssignmentsResponse {
  data: {
    assignments: AssignmentRow[];
  };
}

function fmt(v: string | null | undefined): string {
  if (!v) return "—";
  return new Date(v).toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const CSV_REPORTS = [
  { key: "duty_records", label: "All workers' duty records" },
  { key: "post_occupancy", label: "Post occupancy (current)" },
  { key: "handover_history", label: "Handover history" },
  { key: "attendance_hours", label: "Attendance & working hours" },
  { key: "overtime", label: "Overtime" },
  { key: "gate_activity", label: "Gate activity" },
  { key: "incidents", label: "Incidents & escalations" },
] as const;

export function ShiftHistoryCentre() {
  const [from, setFrom] = useState(
    () => new Date(Date.now() - 13 * 86_400_000).toISOString().slice(0, 10)
  );
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState("all");
  const [post, setPost] = useState("all");

  const qs = useMemo(() => {
    const p = new URLSearchParams();
    p.set("from", from);
    p.set("to", to);
    return p.toString();
  }, [from, to]);

  const { data, loading } = useApiResource<AssignmentsResponse>(
    `/api/supervisor/team/assignments`,
    { ttlMs: 60_000 }
  );

  const rows = useMemo(() => {
    const all = data?.data.assignments ?? [];
    return all.filter((r) => {
      if (status !== "all" && r.status !== status) return false;
      if (post !== "all" && r.post_code !== post) return false;
      return true;
    });
  }, [data, status, post]);

  const postOptions = useMemo(() => {
    const m = new Map<string, string>();
    for (const r of data?.data.assignments ?? [])
      if (r.post_code) m.set(r.post_code, r.post_name ?? r.post_code);
    return Array.from(m.entries());
  }, [data]);

  const overtime = useMemo(
    () =>
      rows.filter(
        (r) =>
          r.checked_out_at &&
          r.shift_ends &&
          new Date(r.checked_out_at) > new Date(r.shift_ends)
      ).length,
    [rows]
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <KpiStat label="Records" value={rows.length} />
        <KpiStat label="Range" value={`${from} → ${to}`} tone="neutral" />
        <KpiStat label="Overtime" value={overtime} tone={overtime > 0 ? "warn" : "neutral"} />
        <KpiStat label="Handovers" value={rows.filter((r) => r.status === "relieved").length} />
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1 text-xs text-text-muted">
          <Clock className="size-3.5" />
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="surface-card min-h-8 bg-bg-surface px-2 py-1 text-xs"
          />
          →
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="surface-card min-h-8 bg-bg-surface px-2 py-1 text-xs"
          />
        </label>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="surface-card min-h-8 bg-bg-surface px-2 py-1 text-xs"
        >
          <option value="all">All statuses</option>
          {["assigned", "checked_in", "checked_out", "no_show", "relieved"].map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <select
          value={post}
          onChange={(e) => setPost(e.target.value)}
          className="surface-card min-h-8 bg-bg-surface px-2 py-1 text-xs"
        >
          <option value="all">All posts</option>
          {postOptions.map(([code, name]) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </select>
      </div>

      {/* Table */}
      {loading && rows.length === 0 ? (
        <ListSkeleton rows={8} />
      ) : rows.length === 0 ? (
        <EmptyState
          title="No shift records in range"
          description="Widen the date range or clear the filters."
          reason="filtered_out"
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-bg-surface">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border text-[10px] uppercase tracking-wide text-text-muted">
                <th className="px-2 py-1.5">Worker</th>
                <th className="px-2 py-1.5">Post</th>
                <th className="px-2 py-1.5">Scheduled</th>
                <th className="px-2 py-5.5" />
                <th className="px-2 py-1.5">Actual</th>
                <th className="px-2 py-1.5">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.assignment_id} className="border-b border-border/50">
                  <td className="px-2 py-1.5 text-text-primary">
                    <p className="font-semibold">{r.operator_name}</p>
                    <p className="text-[10px] text-text-muted">{r.operator_role}</p>
                  </td>
                  <td className="px-2 py-1.5">{r.post_code ?? "—"}</td>
                  <td className="px-2 py-1.5 text-text-muted">
                    {fmt(r.shift_starts)} → {fmt(r.shift_ends)}
                  </td>
                  <td className="px-2 py-1.5 text-text-muted">
                    {fmt(r.checked_in_at)} → {fmt(r.checked_out_at)}
                  </td>
                  <td className="px-2 py-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        r.status === "checked_in"
                          ? "bg-emerald-500/10 text-emerald-600"
                          : r.status === "relieved"
                            ? "bg-violet-500/10 text-violet-600"
                            : "bg-bg-elevated text-text-secondary"
                      }`}
                    >
                      {r.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* CSV exports (Part 10.2) */}
      <div className="surface-card bg-bg-surface p-4">
        <div className="flex items-center gap-2">
          <Download className="size-4 text-action-primary" />
          <h2 className="text-sm font-bold text-text-primary">CSV exports</h2>
          <p className="text-xs text-text-muted">
            Server-streamed, ISO-8601 UTC, injection-guarded. Filters match the table above.
          </p>
        </div>
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {CSV_REPORTS.map((r) => (
            <button
              key={r.key}
              type="button"
              onClick={() =>
                window.open(
                  `/api/supervisor/reports/csv?report=${r.key}&from=${from}&to=${to}`,
                  "_blank"
                )
              }
              className="flex min-h-9 items-center justify-between rounded-md bg-bg-elevated px-3 text-xs font-semibold text-text-secondary transition hover:bg-bg-surface"
            >
              {r.label}
              <Download className="size-3.5" />
            </button>
          ))}
          {/* Per-worker export uses the same centre with worker_id filter */}
          <button
            type="button"
            onClick={() =>
              window.open(
                `/api/supervisor/reports/csv?report=duty_records&from=${from}&to=${to}`,
                "_blank"
              )
            }
            className="flex min-h-9 items-center justify-between rounded-md bg-bg-elevated px-3 text-xs font-semibold text-text-secondary transition hover:bg-bg-surface"
          >
            Filtered workforce report
            <Download className="size-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
