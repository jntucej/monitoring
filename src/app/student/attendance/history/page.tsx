"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { getAuthHeaders } from "@/lib/utils";
import { BookOpen, ChevronRight, Search } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Drawer } from "@/components/ui/drawer";

interface LogRow {
  id: string;
  date: string;
  subjectCode: string | null;
  status: string | null;
  timeIn: string | null;
  deviceSerial: string | null;
  synced: boolean;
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

function fmtTime(ts: string | null): string {
  if (!ts) return "—";
  try { return new Date(ts).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }); } catch { return ts; }
}

function StatusChip({ status }: { status: string }) {
  const cls: Record<string, string> = {
    present: "bg-action-success/10 text-action-success border border-action-success/25",
    absent: "bg-action-danger/10 text-action-danger border border-action-danger/25",
    late: "bg-action-warning/10 text-action-warning border border-action-warning/25",
    unmarked: "bg-bg-elevated text-text-muted border border-border",
  };
  const t = (status || "unmarked").toLowerCase();
  return (
    <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${cls[t] ?? cls.unmarked}`}>
      {status || "UNMARKED"}
    </span>
  );
}

export default function StudentPeriodHistoryPage() {
  const searchParams = useSearchParams();
  const from = searchParams.get("from") ?? "";
  const to = searchParams.get("to") ?? "";
  const [page, setPage] = useState(1);
  const [pageSize] = useState(50);
  const [search, setSearch] = useState("");
  const [data, setData] = useState<LogsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [drawerLog, setDrawerLog] = useState<LogRow | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      params.set("page", String(page));
      params.set("pageSize", String(pageSize));
      const res = await fetch(`/api/student/attendance/logs?${params.toString()}`, {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || body?.data == null) throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
      setData(body.data as LogsPayload);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load history");
    } finally {
      setLoading(false);
    }
  }, [from, to, page, pageSize]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => { setPage(1); }, [from, to]);

  const logs = data?.logs ?? [];
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (!q) return true;
      return (l.subjectCode ?? "").toLowerCase().includes(q)
        || (l.deviceSerial ?? "").includes(q)
        || (l.disputeStatus ?? "").toLowerCase().includes(q);
    });
  }, [logs, search]);

  const totalPages = data?.totalPages ?? 1;

  const timeRange = useMemo(() => {
    if (from && to) return `${from} → ${to}`;
    const today = new Date().toISOString().slice(0, 10);
    const thirtyAgo = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
    return `${thirtyAgo} → ${today}`;
  }, [from, to]);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4 pb-24">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Link href="/student/attendance" className="text-text-muted hover:text-text-primary">
            <ChevronRight className="h-4 w-4 rotate-180" />
          </Link>
          <div>
            <h1 className="text-lg font-bold text-text-primary">Period history</h1>
            <p className="text-xs text-text-muted">Attendance records by date and subject</p>
          </div>
        </div>
        <Badge className="text-[10px] uppercase">{data ? `${data.total} record${data.total === 1 ? "" : "s"}` : "—"}</Badge>
      </div>

      {error && !loading && (
        <div className="rounded-xl border border-action-danger/30 bg-action-danger/5 p-4 text-sm text-action-danger">
          {error}
        </div>
      )}

      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-text-muted" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Subject code · reader · dispute"
            className="pl-7 h-8 text-xs w-56"
          />
        </div>
        <p className="text-[10px] text-text-muted">{timeRange}</p>
      </div>

      <div className="rounded-xl border border-border bg-bg-elevated overflow-hidden">
        {loading && data == null ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 rounded-lg" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-xs text-text-muted">No attendance records match.</p>
          </div>
        ) : (
          <>
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-text-muted border-b border-border">
                  <th className="py-2 pr-3 font-medium">Date</th>
                  <th className="py-2 pr-3 font-medium">Subject</th>
                  <th className="py-2 pr-3 font-medium">Status</th>
                  <th className="py-2 pr-3 font-medium">Check-in</th>
                  <th className="py-2 pr-3 font-medium">Reader</th>
                  <th className="py-2 pr-3 font-medium">Verified</th>
                  <th className="py-2 font-medium">Details</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((l) => (
                  <tr key={l.id} className="border-b border-border/50 hover:bg-bg-base/40">
                    <td className="py-2 pr-3 tabular-nums text-text-secondary">{l.date}</td>
                    <td className="py-2 pr-3 text-text-muted font-mono text-[10px]">{l.subjectCode ?? "—"}</td>
                    <td className="py-2 pr-3"><StatusChip status={l.status ?? ""} /></td>
                    <td className="py-2 pr-3 tabular-nums text-text-secondary">{fmtTime(l.timeIn)}</td>
                    <td className="py-2 pr-3 text-text-muted font-mono text-[10px]">{l.deviceSerial ?? "—"}</td>
                    <td className="py-2 pr-3">
                      <span className={`text-[10px] ${l.synced ? "text-action-success" : "text-text-muted"} font-semibold`}>
                        {l.synced ? "SYNCED" : "PENDING"}
                      </span>
                    </td>
                    <td className="py-2">
                      <button
                        type="button"
                        onClick={() => setDrawerLog(l)}
                        className="text-[10px] text-action-primary hover:underline flex items-center gap-1"
                      >
                        Inspect <ChevronRight className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {filtered.length > 0 && (
              <div className="flex items-center justify-between pt-3">
                <p className="text-[10px] text-text-muted">Page {data?.page ?? 1} of {totalPages}</p>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1}
                    className="rounded-lg bg-bg-surface border border-border px-2 py-1 text-xs text-text-secondary disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page >= totalPages}
                    className="rounded-lg bg-bg-surface border border-border px-2 py-1 text-xs text-text-secondary disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <Drawer
        isOpen={!!drawerLog}
        onClose={() => setDrawerLog(null)}
        title={`Period evidence · ${drawerLog?.subjectCode ?? ""}`.replace("null", "")}
        placement="right"
      >
        {drawerLog && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <p className="text-text-muted uppercase tracking-wide text-[10px]">Date</p>
                <p className="font-mono text-text-primary mt-0.5">{drawerLog.date}</p>
              </div>
              <div>
                <p className="text-text-muted uppercase tracking-wide text-[10px]">Status</p>
                <div className="mt-0.5"><StatusChip status={drawerLog.status ?? ""} /></div>
              </div>
              <div>
                <p className="text-text-muted uppercase tracking-wide text-[10px]">Check-in</p>
                <p className="tabular-nums text-text-primary mt-0.5">{fmtTime(drawerLog.timeIn)}</p>
              </div>
              <div>
                <p className="text-text-muted uppercase tracking-wide text-[10px]">RFID reader</p>
                <p className="font-mono text-text-primary mt-0.5">{drawerLog.deviceSerial ?? "—"}</p>
              </div>
              <div>
                <p className="text-text-muted uppercase tracking-wide text-[10px]">Verified</p>
                <div className="mt-0.5">
                  <span className={`text-[10px] ${drawerLog.synced ? "text-action-success" : "text-action-warning"}`}>
                    {drawerLog.synced ? "Synced" : "Pending sync"}
                  </span>
                </div>
              </div>
              <div>
                <p className="text-text-muted uppercase tracking-wide text-[10px]">Dispute</p>
                <div className="mt-0.5">{drawerLog.disputeStatus ?? "None"}</div>
              </div>
            </div>
            {drawerLog.disputeReason && (
              <div className="rounded-lg border border-action-warning/30 bg-action-warning/5 p-3">
                <p className="text-text-muted uppercase tracking-wide text-[10px] mb-1">Dispute reason</p>
                <p className="text-action-warning text-xs">{drawerLog.disputeReason}</p>
              </div>
            )}
            <div className="rounded-lg border border-border bg-bg-base p-3">
              <p className="text-text-muted uppercase tracking-wide text-[10px] mb-1">Evidence note</p>
              <p className="text-text-secondary">
                Original RFID events are immutable. Any correction creates an auditable adjustment rather than overwriting the source event.
              </p>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
