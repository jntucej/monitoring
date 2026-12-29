"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getAuthHeaders, cn } from "@/lib/utils";
import {
  CalendarDays,
  Clock,
  Cpu,
  Loader2,
  ChevronLeft,
  ChevronRight,
  Filter,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

interface LogRow {
  id: string;
  date: string;
  status: string | null;
  timeIn: string | null;
  timeOut: string | null;
  durationMinutes: number | null;
  deviceSerial: string | null;
  direction: string | null;
  synced: boolean;
  subjectCode: string | null;
  disputeStatus: string | null;
  disputeReason: string | null;
}

interface LogsPayload {
  range: { from: string; to: string };
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  logs: LogRow[];
}

const STATUS_TONE: Record<string, string> = {
  present:
    "bg-action-success/10 text-action-success border border-action-success/25",
  late: "bg-action-warning/10 text-action-warning border border-action-warning/25",
  absent:
    "bg-action-danger/10 text-action-danger border border-action-danger/25",
  unmarked: "bg-bg-elevated text-text-muted border border-border",
};

function fmtTime(ts: string | null): string {
  if (!ts) return "—";
  try {
    return new Date(ts).toLocaleTimeString(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return ts;
  }
}

function fmtDuration(min: number | null): string {
  if (min == null) return "—";
  if (min < 60) return `${min}m`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

export function StudentAttendanceLogs() {
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const thirtyAgo = useMemo(
    () => new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10),
    [],
  );

  const [from, setFrom] = useState(thirtyAgo);
  const [to, setTo] = useState(today);
  const [status, setStatus] = useState<string>("");
  const [subject, setSubject] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize] = useState(20);

  const [data, setData] = useState<LogsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      params.set("from", from);
      params.set("to", to);
      if (status) params.set("status", status);
      if (subject.trim()) params.set("subject", subject.trim().toUpperCase());
      params.set("page", String(page));
      params.set("pageSize", String(pageSize));
      const res = await fetch(
        `/api/student/attendance/logs?${params.toString()}`,
        {
          headers: getAuthHeaders(),
          cache: "no-store",
        },
      );
      const body = await res.json().catch(() => null);
      if (!res.ok || body?.data == null) {
        throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
      }
      setData(body.data as LogsPayload);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load logs");
    } finally {
      setLoading(false);
    }
  }, [from, to, status, subject, page, pageSize]);

  useEffect(() => {
    void load();
  }, [load]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setPage(1);
  }, [from, to, status, subject]);

  const totalPages = data?.totalPages ?? 1;

  return (
    <div className="rounded-xl border border-border bg-bg-elevated p-4 space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-xs font-medium text-text-muted flex items-center gap-1.5">
          <Cpu className="h-3.5 w-3.5" /> Attendance evidence log
        </p>
        <p className="text-[10px] text-text-muted">
          {data ? `${data.total} record${data.total === 1 ? "" : "s"}` : "—"}
        </p>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
        <div>
          <label className="text-[10px] text-text-muted block mb-1">From</label>
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="surface-card w-full bg-bg-base px-2 py-1.5 text-xs text-text-primary focus:outline-none"
          />
        </div>
        <div>
          <label className="text-[10px] text-text-muted block mb-1">To</label>
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="surface-card w-full bg-bg-base px-2 py-1.5 text-xs text-text-primary focus:outline-none"
          />
        </div>
        <div>
          <label className="text-[10px] text-text-muted block mb-1">
            Status
          </label>
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="surface-card w-full bg-bg-base px-2 py-1.5 text-xs text-text-primary focus:outline-none"
          >
            <option value="">All</option>
            <option value="present">Present</option>
            <option value="late">Late</option>
            <option value="absent">Absent</option>
            <option value="unmarked">Unmarked</option>
          </select>
        </div>
        <div>
          <label className="text-[10px] text-text-muted block mb-1">
            Subject
          </label>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="e.g. DBMS"
            className="surface-card w-full bg-bg-base px-2 py-1.5 text-xs text-text-primary focus:outline-none"
          />
        </div>
      </div>

      {/* Loading */}
      {loading && !data && (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-8 rounded-lg" />
          ))}
        </div>
      )}

      {/* Error */}
      {error && !loading && (
        <p className="text-xs text-action-danger">{error}</p>
      )}

      {/* Table */}
      {data && !loading && (
        <>
          {data.logs.length === 0 ? (
            <p className="text-xs text-text-muted py-6 text-center">
              No attendance records in this range.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-text-muted border-b border-border">
                    <th className="py-2 pr-3 font-medium">Date</th>
                    <th className="py-2 pr-3 font-medium">Status</th>
                    <th className="py-2 pr-3 font-medium">Check-in</th>
                    <th className="py-2 pr-3 font-medium">Check-out</th>
                    <th className="py-2 pr-3 font-medium">Duration</th>
                    <th className="py-2 pr-3 font-medium">Subject</th>
                    <th className="py-2 pr-3 font-medium">RFID reader</th>
                    <th className="py-2 pr-3 font-medium">Verified</th>
                    <th className="py-2 font-medium">Correction</th>
                  </tr>
                </thead>
                <tbody>
                  {data.logs.map((log) => {
                    const tone =
                      STATUS_TONE[(log.status ?? "").toLowerCase()] ??
                      STATUS_TONE.unmarked;
                    return (
                      <tr
                        key={log.id}
                        className="border-b border-border/50 hover:bg-bg-base/40"
                      >
                        <td className="py-2 pr-3 tabular-nums text-text-secondary">
                          <span className="inline-flex items-center gap-1">
                            <CalendarDays className="h-3 w-3" />
                            {log.date}
                          </span>
                        </td>
                        <td className="py-2 pr-3">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${tone}`}
                          >
                            {log.status ?? "UNMARKED"}
                          </span>
                        </td>
                        <td className="py-2 pr-3 tabular-nums text-text-secondary">
                          {fmtTime(log.timeIn)}
                        </td>
                        <td className="py-2 pr-3 tabular-nums text-text-secondary">
                          {fmtTime(log.timeOut)}
                        </td>
                        <td className="py-2 pr-3 tabular-nums text-text-secondary">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {fmtDuration(log.durationMinutes)}
                          </span>
                        </td>
                        <td className="py-2 pr-3 text-text-secondary">
                          {log.subjectCode ?? "—"}
                        </td>
                        <td className="py-2 pr-3 text-text-muted font-mono text-[10px]">
                          {log.deviceSerial ? log.deviceSerial : "—"}
                        </td>
                        <td className="py-2 pr-3">
                          {log.synced ? (
                            <span className="text-[10px] text-action-success font-semibold">
                              SYNCED
                            </span>
                          ) : (
                            <span className="text-[10px] text-text-muted">
                              PENDING
                            </span>
                          )}
                        </td>
                        <td className="py-2 text-text-muted text-[10px]">
                          {log.disputeStatus ? (
                            <span title={log.disputeReason ?? ""}>
                              {log.disputeStatus}
                            </span>
                          ) : (
                            "—"
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination */}
          {data.logs.length > 0 && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-[10px] text-text-muted">
                Page {data.page} of {totalPages}
              </p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page <= 1}
                  className="inline-flex items-center gap-1 rounded-lg bg-bg-surface border border-border px-2 py-1 text-xs text-text-secondary hover:text-text-primary disabled:opacity-40"
                >
                  <ChevronLeft className="h-3 w-3" /> Prev
                </button>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page >= totalPages}
                  className="inline-flex items-center gap-1 rounded-lg bg-bg-surface border border-border px-2 py-1 text-xs text-text-secondary hover:text-text-primary disabled:opacity-40"
                >
                  Next <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default StudentAttendanceLogs;
