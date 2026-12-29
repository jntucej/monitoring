"use client";

/**
 * /student/state — the consolidated student state snapshot.
 * Consumes GET /api/student/state (single call, null-tolerant).
 */
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { AttendanceThresholdMeter } from "@/components/student/AttendanceThresholdMeter";

export default function StatePage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/state", {
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok || !json.success)
        throw new Error(json.error?.message ?? `HTTP ${res.status}`);
      setData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load state");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const academic = data?.academic;
  const identity = data?.identity;

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 space-y-4">
      <h1 className="text-xl font-bold text-text-primary">My State</h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Single consolidated snapshot: identity, academics, dues, and watch state"
        contextLabel="Student State"
        statusSummary="One call returns identity/cohort, live academic snapshot, active gate/watch state, and eligibility verdict."
        why="The definitive view of where you stand academically and financially this semester."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
      />

      {error && (
        <div className="surface-card bg-rose-500/10 p-3 text-sm text-action-danger">
          {error}
        </div>
      )}
      {loading && !data && <PageLoading />}

      {data && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {identity && (
            <WidgetBoundary name="state-identity">
              <div className="surface-card p-4">
                <h3 className="text-sm font-semibold text-text-primary mb-2">
                  Identity & Cohort
                </h3>
                <dl className="space-y-1 text-sm">
                  <div className="flex justify-between border-b border-border/50 pb-1">
                    <dt className="text-text-muted">Roll No</dt>
                    <dd className="text-text-secondary">
                      {identity.rollNo ?? "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between border-b border-border/50 pb-1">
                    <dt className="text-text-muted">Name</dt>
                    <dd className="text-text-secondary">{identity.name}</dd>
                  </div>
                  <div className="flex justify-between border-b border-border/50 pb-1">
                    <dt className="text-text-muted">Program</dt>
                    <dd className="text-text-secondary">
                      {identity.program ?? "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between border-b border-border/50 pb-1">
                    <dt className="text-text-muted">Branch</dt>
                    <dd className="text-text-secondary">
                      {identity.branch ?? "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between border-b border-border/50 pb-1">
                    <dt className="text-text-muted">Section / Semester</dt>
                    <dd className="text-text-secondary">
                      {identity.section ?? "—"} / {identity.semester ?? "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between border-b border-border/50 pb-1">
                    <dt className="text-text-muted">Hostel Block</dt>
                    <dd className="text-text-secondary">
                      {identity.hostelBlock ?? "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between pb-1">
                    <dt className="text-text-muted">Residential</dt>
                    <dd className="text-text-secondary">
                      {identity.isResidential ? "Hosteller" : "Day Scholar"}
                    </dd>
                  </div>
                </dl>
              </div>
            </WidgetBoundary>
          )}
          {academic && (
            <WidgetBoundary name="state-academic">
              <div className="surface-card p-4">
                <h3 className="text-sm font-semibold text-text-primary mb-2">
                  Academic Snapshot
                </h3>
                <dl className="space-y-1 text-sm">
                  <div className="flex justify-between border-b border-border/50 pb-1">
                    <dt className="text-text-muted">Attendance</dt>
                    <dd className="text-text-secondary">
                      {academic.attendedClasses ?? 0} /{" "}
                      {academic.totalClasses ?? 0}
                    </dd>
                  </div>
                  <div className="flex justify-between border-b border-border/50 pb-1">
                    <dt className="text-text-muted">Aggregate %</dt>
                    <dd className="text-text-secondary">
                      {academic.aggregatePct ?? "—"}%
                    </dd>
                  </div>
                  <div className="flex justify-between border-b border-border/50 pb-1">
                    <dt className="text-text-muted">Hall Ticket</dt>
                    <dd className="text-text-secondary">
                      {academic.hallTicketStatus ?? "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between border-b border-border/50 pb-1">
                    <dt className="text-text-muted">Dues Balance</dt>
                    <dd className="text-text-secondary">
                      ₹{academic.duesBalanceInr ?? 0}
                    </dd>
                  </div>
                  <div className="flex justify-between border-b border-border/50 pb-1">
                    <dt className="text-text-muted">Disciplinary Clearance</dt>
                    <dd className="text-text-secondary">
                      {academic.disciplinaryClearance ? "Cleared" : "—"}
                    </dd>
                  </div>
                </dl>
                {academic.attendedClasses != null &&
                  academic.totalClasses != null && (
                    <AttendanceThresholdMeter
                      attended={academic.attendedClasses}
                      total={academic.totalClasses}
                    />
                  )}
              </div>
            </WidgetBoundary>
          )}
        </div>
      )}

      <DrillDownNav
        links={[
          { href: "/student/dashboard", label: "Home" },
          { href: "/student/attendance", label: "Attendance" },
          { href: "/student/fees", label: "Fees" },
        ]}
      />
    </div>
  );
}
