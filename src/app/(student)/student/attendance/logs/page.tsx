"use client";

/**
 * /student/attendance/logs — personal attendance evidence log.
 * Consumes GET /api/student/attendance/logs.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

interface LogRow {
  id: string;
  date: string;
  status: string | null;
  time_in: string | null;
  time_out: string | null;
  device_serial: string | null;
  direction: string | null;
  synced: boolean | null;
  dispute_status: string | null;
  dispute_reason: string | null;
}

interface LogsPayload {
  logs: LogRow[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  range: { from: string; to: string };
}

const STATUS_TONE: Record<string, string> = {
  present:
    "bg-action-success/10 text-action-success border border-action-success/25",
  late: "bg-action-warning/10 text-action-warning border border-action-warning/25",
  absent:
    "bg-action-danger/10 text-action-danger border border-action-danger/25",
  unmarked: "bg-bg-elevated text-text-muted border border-border",
};

export default function AttendanceLogsPage() {
  const [data, setData] = useState<LogsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("");

  const today = new Date().toISOString().slice(0, 10);
  const thirtyAgo = new Date(Date.now() - 29 * 86400000)
    .toISOString()
    .slice(0, 10);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({
      from: thirtyAgo,
      to: today,
      page: "1",
      pageSize: "50",
    });
    if (statusFilter) params.set("status", statusFilter);
    try {
      const res = await fetch(`/api/student/attendance/logs?${params}`, {
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok || !json.success)
        throw new Error(json.error?.message ?? `HTTP ${res.status}`);
      setData(json.data);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Failed to load attendance logs",
      );
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const logs = useMemo(
    () =>
      (data?.logs ?? []).filter(
        (l) => !statusFilter || l.status === statusFilter,
      ),
    [data, statusFilter],
  );

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Attendance Logs</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Immutable attendance evidence: check-in/out, RFID reader, source, sync state, and dispute history"
        contextLabel="Attendance Evidence Log"
        statusSummary="One row per attendance record for you, joined with any attendance dispute on the same date."
        why="Use this as evidence if you need to dispute a marked-absent record."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
        secondaryAction={{
          label: "Dispute",
          href: "/student/attendance/dispute",
        }}
      />

      {error && (
        <div className="surface-card bg-rose-500/10 p-3 text-sm text-action-danger">
          {error}
        </div>
      )}
      {loading && !data && <PageLoading />}

      {data && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <WidgetBoundary name="attendance-logs-filters">
            <div className="surface-card p-4">
              <h3 className="text-sm font-semibold text-text-primary mb-2">
                Filters
              </h3>
              <div className="space-y-2">
                <label className="text-xs font-semibold text-text-muted uppercase">
                  Status
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="w-full border border-border rounded bg-bg-base p-2 text-sm focus:outline-none"
                >
                  <option value="">All</option>
                  <option value="present">Present</option>
                  <option value="late">Late</option>
                  <option value="absent">Absent</option>
                  <option value="unmarked">Unmarked</option>
                </select>
                <p className="text-[10px] text-text-muted">
                  {data.range.from} → {data.range.to}
                </p>
              </div>
            </div>
          </WidgetBoundary>

          <WidgetBoundary name="attendance-logs-table">
            <div className="surface-card p-4 lg:col-span-2">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="text-left text-text-muted text-xs uppercase tracking-wide border-b border-border">
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Time In</th>
                    <th className="px-3 py-2">Time Out</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Reader</th>
                    <th className="px-3 py-2">Dispute</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {logs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="px-3 py-4 text-center text-xs text-text-muted"
                      >
                        No logs found.
                      </td>
                    </tr>
                  ) : (
                    logs.map((l) => {
                      const tone =
                        STATUS_TONE[l.status ?? "unmarked"] ??
                        STATUS_TONE.unmarked;
                      return (
                        <tr key={l.id} className="border-b border-border/50">
                          <td className="px-3 py-2 text-text-secondary">
                            {l.date}
                          </td>
                          <td className="px-3 py-2 text-text-muted">
                            {l.time_in
                              ? new Date(l.time_in).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })
                              : "—"}
                          </td>
                          <td className="px-3 py-2 text-text-muted">
                            {l.time_out
                              ? new Date(l.time_out).toLocaleTimeString([], {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })
                              : "—"}
                          </td>
                          <td className="px-3 py-2">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${tone}`}
                            >
                              {l.status ?? "—"}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-text-muted">
                            {l.device_serial ?? "—"}
                          </td>
                          <td className="px-3 py-2 text-[10px] text-text-muted">
                            {l.dispute_status ?? "—"}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </WidgetBoundary>
        </div>
      )}

      <DrillDownNav
        links={[
          { href: "/student/attendance", label: "Attendance" },
          { href: "/student/dashboard", label: "Home" },
        ]}
      />
    </div>
  );
}
