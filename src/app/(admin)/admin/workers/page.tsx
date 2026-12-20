"use client";
import { POLL_INTERVALS } from "@/config/app-constants";


import React, { useState, lazy, Suspense } from "react";
import { AlertCircle } from "lucide-react";
import { WorkerShiftTracker, WorkerShift } from "@/components/admin/WorkerShiftTracker";
import { useApi } from "@/hooks/useApi";
import { useLiveRefresh } from "@/hooks/useLiveRefresh"
import { CampusStatusBar } from "@/components/admin/CampusStatusBar";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PresenceKpiStrip } from "@/components/presence/PresenceKpiStrip";
import { ArrowRight } from "lucide-react";

const WorkerMonthlyReviewPanel = lazy(
  () => import("@/components/admin/WorkerMonthlyReviewPanel")
);
export default function AdminWorkersPage() {
const api = useApi();

  const [shifts, setShifts] = useState<WorkerShift[]>([]);
  const [summary, setSummary] = useState({
    totalActive: 0,
    onShift: 0,
    lateArrivals: 0,
    offShift: 0,
    shiftAdherenceRate: 0,
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchShifts = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch("/api/workers/shifts", {
        headers: api.getHeaders(),
        cache: "no-store",
      });
      const json = await res.json();
      if (json?.success) {
        const payload = json.data ?? json;
        setShifts(payload.shifts || []);
        if (payload.summary) setSummary(payload.summary);
      } else {
        const msg = typeof json.error === "string" ? json.error : json.error?.message || "Failed to load worker shifts";
        setError(msg);
      }
    } catch (err) {
      console.error("Error fetching worker shifts:", err);
      setError("Network error loading worker shifts");
    } finally {
      setLoading(false);
    }
  };

  // Live toggle drives refetch; polls every 30s while Live.
  useLiveRefresh(fetchShifts, { intervalMs: POLL_INTERVALS.normal });

  return (
    
      <div className="min-h-dvh bg-[var(--bg)]">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Manage and monitor workers for campus operations."
        why="Changing a worker's PIN here takes effect on their kiosk device within seconds."
        contextLabel="Workers"
        statusSummary="Review current workers state and take action below."
        primaryAction={{ label: "Admin Overview", href: "/admin" }}
        secondaryAction={{ label: "Campus Reports", href: "/admin/reports" }}
      />
      <CampusStatusBar />
      <div className="p-4 sm:p-6 space-y-4 sm:space-y-6">
      <PresenceKpiStrip candidateType="WORKER" />
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted">
            Track daily worker shifts, contractor compliance, late check-ins, and duty progress.
          </p>
        </div>
      </div>

      {error && (
        <div className="surface-card p-4 bg-rose-500/10 text-rose-400 text-sm flex items-center gap-2">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && shifts.length === 0 ? (
        <div className="flex justify-center items-center py-20">
          <div className="size-6 border-4 border-amber-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <>
          <WorkerShiftTracker shifts={shifts} summary={summary} />
          <Suspense fallback={null}>
            <WorkerMonthlyReviewPanel />
          </Suspense>
          <a
            href="/admin/workers/config"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-action-primary hover:underline"
          >
            Worker type & block configuration <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </>
      )}
    </div>
      </div>
    
    

  );
}


