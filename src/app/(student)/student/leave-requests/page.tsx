"use client";

/**
 * /student/leave-requests — view your submitted leave / gate pass requests.
 * Consumes GET /api/student/leave.
 */
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import Link from "next/link";

interface LeaveRequest {
  id: string;
  type: string;
  from: string;
  to: string;
  reason: string | null;
  status: string;
  createdAt: string;
}

interface LeavePayload {
  requests: LeaveRequest[];
}

const STATUS_TONE: Record<string, string> = {
  PENDING: "bg-amber-500/10 text-amber-700 border border-amber-500/25",
  APPROVED: "bg-emerald-500/10 text-emerald-700 border border-emerald-500/25",
  REJECTED: "bg-rose-500/10 text-rose-700 border border-rose-500/25",
  CANCELLED: "bg-bg-elevated text-text-muted border border-border",
};

export default function LeaveRequestsPage() {
  const [data, setData] = useState<LeavePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/leave", {
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok || !json.success)
        throw new Error(json.error?.message ?? `HTTP ${res.status}`);
      setData(json.data);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Failed to load leave requests",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">Leave Requests</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="View your submitted leave and gate pass requests and their status"
        contextLabel="Leave & Pass Requests"
        statusSummary="Each request shows its type, dates, reason, and current approval stage."
        why="Track where your request is in the chain — pending guardian, warden, or admin approval."
        primaryAction={{
          label: "New Request",
          href: "/student/permissions/new",
        }}
        secondaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />

      {error && (
        <div className="surface-card bg-rose-500/10 p-3 text-sm text-action-danger">
          {error}
        </div>
      )}
      {loading && !data && <PageLoading />}

      {data && (
        <WidgetBoundary name="leave-requests">
          {(data.requests ?? []).length === 0 ? (
            <div className="surface-card p-8 text-center">
              <p className="text-sm font-medium text-text-primary">
                No leave requests yet.
              </p>
              <p className="text-xs text-text-muted mt-1">
                Request a gate pass or leave from{" "}
                <Link
                  href="/student/permissions/new"
                  className="text-action-primary hover:underline"
                >
                  New Request
                </Link>
                .
              </p>
            </div>
          ) : (
            <div className="surface-card overflow-x-auto">
              <table className="w-full min-w-[600px] text-sm">
                <thead>
                  <tr className="text-left text-text-muted text-xs uppercase tracking-wide border-b border-border">
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2">From</th>
                    <th className="px-3 py-2">To</th>
                    <th className="px-3 py-2">Reason</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">Requested</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {data.requests.map((r) => {
                    const tone = STATUS_TONE[r.status] ?? STATUS_TONE.PENDING;
                    return (
                      <tr
                        key={r.id}
                        className="border-b border-border/50 hover:bg-bg-base/40"
                      >
                        <td className="px-3 py-2 text-text-secondary">
                          {r.type}
                        </td>
                        <td className="px-3 py-2 text-text-muted">{r.from}</td>
                        <td className="px-3 py-2 text-text-muted">{r.to}</td>
                        <td className="px-3 py-2 text-text-secondary truncate max-w-[200px]">
                          {r.reason ?? "—"}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${tone}`}
                          >
                            {r.status}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-text-muted text-xs">
                          {new Date(r.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </WidgetBoundary>
      )}

      <DrillDownNav
        links={[
          { href: "/student/permissions/new", label: "New Request" },
          { href: "/student/dashboard", label: "Home" },
        ]}
      />
    </div>
  );
}
