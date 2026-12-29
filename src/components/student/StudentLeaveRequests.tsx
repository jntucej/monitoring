"use client";

/**
 * StudentLeaveRequests — your leave requests and history.
 * Consumes GET /api/student/leave.
 */
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CalendarDays, AlertCircle } from "lucide-react";

interface LeaveRow {
  id: string;
  type: string;
  from_date: string;
  to_date: string;
  status: string;
  reason: string | null;
  applied_at: string;
  decided_at: string | null;
}

interface LeavePayload {
  leaves: LeaveRow[];
}

const STATUS_TONE: Record<string, string> = {
  pending: "bg-amber-500/10 text-amber-700 border border-amber-500/25",
  approved: "bg-emerald-500/10 text-emerald-700 border border-emerald-500/25",
  rejected: "bg-rose-500/10 text-rose-700 border border-rose-500/25",
  cancelled: "bg-bg-elevated text-text-muted border border-border",
};

export function StudentLeaveRequests() {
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
    <WidgetBoundary name="leave-requests">
      {loading && <PageLoading />}
      {error && (
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-action-danger">{error}</p>
          </CardContent>
        </Card>
      )}
      {data && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <CalendarDays className="h-4 w-4" aria-hidden /> Leave Requests
            </CardTitle>
          </CardHeader>
          <CardContent>
            {(data.leaves ?? []).length === 0 ? (
              <div className="py-8 text-center">
                <AlertCircle
                  className="h-8 w-8 mx-auto mb-2 text-text-muted"
                  aria-hidden
                />
                <p className="text-sm text-text-secondary">
                  No leave requests yet.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {data.leaves.map((l) => {
                  const tone = STATUS_TONE[l.status] ?? STATUS_TONE.pending;
                  return (
                    <div
                      key={l.id}
                      className="border-b border-border/50 pb-3 text-sm"
                    >
                      <div className="flex justify-between items-start">
                        <div>
                          <p className="text-sm font-semibold text-text-primary">
                            {l.type}
                          </p>
                          <p className="text-xs text-text-muted">
                            {new Date(l.from_date).toLocaleDateString()} →{" "}
                            {new Date(l.to_date).toLocaleDateString()}
                          </p>
                        </div>
                        <Badge
                          variant={
                            l.status === "approved" ? "default" : "secondary"
                          }
                          className="text-[10px]"
                        >
                          {l.status}
                        </Badge>
                      </div>
                      {l.reason && (
                        <p className="text-[11px] text-text-secondary mt-1">
                          {l.reason}
                        </p>
                      )}
                      <div className="mt-2 flex items-center gap-3 text-[10px] text-text-muted">
                        <span>
                          Applied {new Date(l.applied_at).toLocaleDateString()}
                        </span>
                        {l.decided_at && (
                          <span>
                            Decided{" "}
                            {new Date(l.decided_at).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </WidgetBoundary>
  );
}
