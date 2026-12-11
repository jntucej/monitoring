"use client";

import { POLL_INTERVALS } from "@/config/app-constants";

import React, { useState, lazy, Suspense } from "react";
import { AlertCircle } from "lucide-react";
import { FacultyTracking } from "@/components/admin/FacultyTracking";
import { FacultyMemberAttendance, DepartmentAttendanceSummary } from "@/lib/types";
import { useApi } from "@/hooks/useApi";
import { useLiveRefresh } from "@/hooks/useLiveRefresh"
import { CampusStatusBar } from "@/components/admin/CampusStatusBar";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PresenceKpiStrip } from "@/components/presence/PresenceKpiStrip";

const FacultyMonthlyReviewPanel = lazy(
  () => import("@/components/admin/FacultyMonthlyReviewPanel")
);
export default function AdminFacultyPage() {
const api = useApi();

  const [records, setRecords] = useState<FacultyMemberAttendance[]>([]);
  const [summary, setSummary] = useState({
    totalFaculty: 0,
    presentToday: 0,
    currentlyInside: 0,
    currentlyOutside: 0,
    lateArrivals: 0,
    absentCount: 0,
    overallAttendanceRate: 0,
  });
  const [departmentSummaries, setDepartmentSummaries] = useState<DepartmentAttendanceSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchFacultyAttendance = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch("/api/faculty/attendance", {
        headers: api.getHeaders(),
        cache: "no-store",
      });
      const json = await res.json();
      if (json?.success) {
        const payload = json.data ?? json;
        setRecords(payload.records || []);
        if (payload.summary) setSummary(payload.summary);
        if (payload.departmentSummaries) setDepartmentSummaries(payload.departmentSummaries);
      } else {
        const msg = typeof json.error === "string" ? json.error : json.error?.message || "Failed to fetch faculty attendance data";
        setError(msg);
      }
    } catch (err) {
      console.error("Error loading faculty attendance:", err);
      setError("Network error fetching faculty attendance");
    } finally {
      setLoading(false);
    }
  };

  // Live toggle drives refetch; polls every 30s while Live.
  useLiveRefresh(fetchFacultyAttendance, { intervalMs: POLL_INTERVALS.normal });

  return (
    
      <div className="min-h-dvh bg-[var(--bg)]">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Manage and monitor faculty for campus operations."
        why="Edit fields here to correct academic records; changes are logged and visible to HOD and OIE."
        contextLabel="Faculty"
        statusSummary="Review current faculty state and take action below."
        primaryAction={{ label: "Admin Overview", href: "/admin" }}
        secondaryAction={{ label: "Campus Reports", href: "/admin/reports" }}
      />
      <CampusStatusBar />
      <div className="px-4 pt-3 sm:px-6"><PresenceKpiStrip candidateType="FACULTY" /></div>
      <div className="p-4 sm:p-6 space-y-4 sm:space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-sm text-muted">
            Real-time entry/exit logs, punctuality tracking, and department-level attendance metrics.
          </p>
        </div>
      </div>

      {error && (
        <div className="surface-card p-4 bg-rose-500/10 text-rose-400 text-sm flex items-center gap-2">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && records.length === 0 ? (
        <div className="flex justify-center items-center py-20">
          <div className="size-6 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <>
          <FacultyTracking
            records={records}
            summary={summary}
            departmentSummaries={departmentSummaries}
          />
          <Suspense fallback={null}>
            <FacultyMonthlyReviewPanel />
          </Suspense>
        </>
      )}
    </div>
      </div>
    
    

  );
}
