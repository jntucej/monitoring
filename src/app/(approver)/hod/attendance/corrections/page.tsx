"use client";

import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { CheckCircle2, Loader2, RefreshCw, XCircle, Clock, User, CalendarDays } from "lucide-react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

interface Correction {
  id: string;
  person_id: string;
  student_name: string | null;
  student_roll: string | null;
  date: string;
  reason: string;
  evidence: string | null;
  status: string;
  resolution: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
}

interface CorrectionsPayload {
  corrections: Correction[];
}

const STATUS_COLORS: Record<string, string> = {
  OPEN: "bg-action-warning/10 text-action-warning border border-action-warning/25",
  IN_REVIEW: "bg-action-info/10 text-action-info border border-action-info/25",
  RESOLVED: "bg-action-success/10 text-action-success border border-action-success/25",
  DISMISSED: "bg-action-danger/10 text-action-danger border border-action-danger/25",
};

export default function HodAttendanceCorrectionsPage() {
  const [data, setData] = useState<CorrectionsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [resolving, setResolving] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState("OPEN");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/hod/attendance/corrections?status=${statusFilter}`, {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || body?.data == null) throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
      setData(body.data as CorrectionsPayload);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load corrections");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => { void load(); }, [load]);

  const resolve = useCallback(async (id: string, approve: boolean, resolution: string) => {
    setResolving(id);
    try {
      const res = await fetch(`/api/hod/attendance/corrections/${id}/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ approve, resolution }),
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || body?.data == null) throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to resolve");
    } finally {
      setResolving(null);
    }
  }, [load]);

  const items = data?.corrections ?? [];

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4 pb-24">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Link href="/hod/attendance" className="text-text-muted hover:text-text-primary">
            <Clock className="h-4 w-4 rotate-180" />
          </Link>
          <div>
            <h1 className="text-lg font-bold text-text-primary">Attendance corrections</h1>
            <p className="text-xs text-text-muted">Department review queue for student attendance disputes</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="surface-card bg-bg-base px-2 py-1.5 text-xs text-text-primary focus:outline-none"
          >
            <option value="OPEN">Open</option>
            <option value="IN_REVIEW">In review</option>
            <option value="RESOLVED">Resolved</option>
            <option value="DISMISSED">Dismissed</option>
            <option value="all">All</option>
          </select>
          <Button size="sm" variant="secondary" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </div>

      {error && !loading && (
        <div className="rounded-xl border border-action-danger/30 bg-action-danger/5 p-4 text-sm text-action-danger">
          {error}
        </div>
      )}

      {loading && items.length === 0 ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-24 rounded-xl" />)}
        </div>
      ) : items.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center">
            <p className="text-xs text-text-muted">No corrections match this filter.</p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((c) => (
            <Card key={c.id}>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="h-8 w-8 rounded-full bg-bg-elevated flex items-center justify-center">
                      <User className="h-4 w-4 text-text-muted" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-text-primary truncate">{c.student_name ?? "Unknown student"}</p>
                      <p className="text-[10px] text-text-muted font-mono">{c.student_roll ?? c.person_id}</p>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${STATUS_COLORS[c.status] ?? "bg-bg-elevated text-text-muted border border-border"}`}>
                    {c.status}
                  </span>
                  <Link
                    href={`/hod/attendance/corrections/${c.id}`}
                    className="text-xs font-semibold text-action-info hover:underline"
                  >
                    View details →
                  </Link>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <div>
                    <p className="text-[10px] text-text-muted uppercase tracking-wide">Date</p>
                    <p className="text-text-secondary flex items-center gap-1 mt-0.5">
                      <CalendarDays className="h-3 w-3" /> {c.date}
                    </p>
                  </div>
                  <div className="col-span-2 sm:col-span-2">
                    <p className="text-[10px] text-text-muted uppercase tracking-wide">Reason</p>
                    <p className="text-text-secondary mt-0.5">{c.reason}</p>
                  </div>
                  {c.evidence && (
                    <div className="col-span-full">
                      <p className="text-[10px] text-text-muted uppercase tracking-wide">Evidence</p>
                      <p className="text-text-secondary mt-0.5">{c.evidence}</p>
                    </div>
                  )}
                  {c.resolution && (
                    <div className="col-span-full">
                      <p className="text-[10px] text-text-muted uppercase tracking-wide">Resolution</p>
                      <p className="text-text-secondary mt-0.5">{c.resolution}</p>
                    </div>
                  )}
                </div>

                {c.status === "OPEN" || c.status === "IN_REVIEW" ? (
                  <div className="flex items-center gap-2 pt-2 border-t border-border">
                    <input
                      type="text"
                      placeholder="Resolution note (optional)"
                      id={`res-${c.id}`}
                      className="flex-1 bg-bg-base border border-border rounded-lg px-2 py-1.5 text-xs text-text-primary focus:outline-none"
                    />
                    <Button
                      size="sm"
                      onClick={() => {
                        const note = (document.getElementById(`res-${c.id}`) as HTMLInputElement)?.value ?? "";
                        void resolve(c.id, true, note);
                      }}
                      disabled={resolving === c.id}
                    >
                      {resolving === c.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCircle2 className="h-3.5 w-3.5" />}
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        const note = (document.getElementById(`res-${c.id}`) as HTMLInputElement)?.value ?? "";
                        void resolve(c.id, false, note);
                      }}
                      disabled={resolving === c.id}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                  </div>
                ) : null}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
