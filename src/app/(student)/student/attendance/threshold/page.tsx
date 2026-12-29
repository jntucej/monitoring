"use client";

/**
 * /student/attendance/threshold — config-driven attendance verdict.
 * Consumes GET /api/student/attendance/threshold.
 */
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { AttendanceThresholdMeter } from "@/components/student/AttendanceThresholdMeter";

interface ThresholdPayload {
  present: number;
  total: number;
  pct: number;
  targetPct: number;
  classesNeededToReach75: number;
  status: "safe" | "warn" | "critical" | "no-data" | "detained";
  note: string;
  verdict: {
    status: string;
    aggregatePct: number;
    hallTicketLocked: boolean;
    condonationRemedyAvailable: boolean;
    eligibleMinPct: number;
    condonationMinPct: number;
    classesNeededToReachEligible?: number;
  };
}

const STATUS_LABEL: Record<string, string> = {
  safe: "Eligible",
  warn: "At Risk",
  critical: "Condonation Required",
  "no-data": "No Data",
  detained: "Detained",
};

export default function AttendanceThresholdPage() {
  const [data, setData] = useState<ThresholdPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/student/attendance/threshold", {
        headers: getAuthHeaders(),
      });
      const json = await res.json();
      if (!res.ok || !json.success)
        throw new Error(json.error?.message ?? `HTTP ${res.status}`);
      setData(json.data);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Failed to load attendance threshold",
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
      <h1 className="text-xl font-bold text-text-primary">
        Attendance Threshold
      </h1>
      <ContextSituationBar
        roleLabel="Student"
        purpose="Config-driven attendance verdict: whether you are eligible, at risk, or need condonation"
        contextLabel="Attendance Verdict"
        statusSummary="Reads threshold + condonation floor from config and real attendance from records. Never fabricates values."
        why="Hall-ticket eligibility depends on clearing the eligible minimum percentage; condonation is only available in the band."
        primaryAction={{ label: "Dashboard", href: "/student/dashboard" }}
        secondaryAction={{ label: "Logs", href: "/student/attendance/logs" }}
      />

      {error && (
        <div className="surface-card bg-rose-500/10 p-3 text-sm text-action-danger">
          {error}
        </div>
      )}
      {loading && !data && <PageLoading />}

      {data && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <WidgetBoundary name="threshold-meter">
            <div className="surface-card p-4 lg:col-span-2">
              <h3 className="text-sm font-semibold text-text-primary mb-2">
                Threshold Meter
              </h3>
              <AttendanceThresholdMeter
                attended={data.present}
                total={data.total}
                targetPct={data.targetPct}
              />
              <p className="mt-2 text-[11px] text-text-muted">{data.note}</p>
            </div>
          </WidgetBoundary>

          <WidgetBoundary name="threshold-verdict">
            <div className="surface-card p-4">
              <h3 className="text-sm font-semibold text-text-primary mb-2">
                Verdict
              </h3>
              <dl className="space-y-1 text-sm">
                <div className="flex justify-between border-b border-border/50 pb-1">
                  <dt className="text-text-muted">Status</dt>
                  <dd className={`text-text-secondary font-medium capitalize`}>
                    {STATUS_LABEL[data.status] ?? data.status}
                  </dd>
                </div>
                <div className="flex justify-between border-b border-border/50 pb-1">
                  <dt className="text-text-muted">Present / Total</dt>
                  <dd className="text-text-secondary">
                    {data.present} / {data.total}
                  </dd>
                </div>
                <div className="flex justify-between border-b border-border/50 pb-1">
                  <dt className="text-text-muted">Aggregate %</dt>
                  <dd className="text-text-secondary">{data.pct}%</dd>
                </div>
                <div className="flex justify-between border-b border-border/50 pb-1">
                  <dt className="text-text-muted">Target %</dt>
                  <dd className="text-text-secondary">{data.targetPct}%</dd>
                </div>
                <div className="flex justify-between border-b border-border/50 pb-1">
                  <dt className="text-text-muted">Classes Needed</dt>
                  <dd className="text-text-secondary">
                    {data.classesNeededToReach75}
                  </dd>
                </div>
                <div className="flex justify-between pb-1">
                  <dt className="text-text-muted">Eligible Min</dt>
                  <dd className="text-text-secondary">
                    {data.verdict.eligibleMinPct}%
                  </dd>
                </div>
              </dl>
            </div>
          </WidgetBoundary>

          {data.verdict.condonationRemedyAvailable && (
            <WidgetBoundary name="threshold-condonation">
              <div className="surface-card p-4 bg-emerald-500/5 border border-emerald-500/25">
                <h3 className="text-sm font-semibold text-action-emerald mb-2">
                  Condonation Available
                </h3>
                <p className="text-xs text-text-muted">
                  Your attendance is in the condonation band. Apply via{" "}
                  <a
                    href="/student/attendance/condonation"
                    className="text-emerald-600 hover:underline font-medium"
                  >
                    Condonation Application
                  </a>
                  .
                </p>
              </div>
            </WidgetBoundary>
          )}
        </div>
      )}

      <DrillDownNav
        links={[
          { href: "/student/attendance", label: "Attendance" },
          { href: "/student/dashboard", label: "Home" },
          { href: "/student/attendance/condonation", label: "Condonation" },
        ]}
      />
    </div>
  );
}
