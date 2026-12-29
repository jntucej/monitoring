/**
 * Student Attendance — full flexibility-pillar reference implementation.
 *
 * Pillars:
 *  1. See      — period picker (today / week / last week / month / last month / all)
 *  2. Edit     — "mark present" request (via useDispute → /api/student/attendance/dispute)
 *  3. Dispute  — raise a dispute on a specific day (same endpoint)
 *  4. Review   — (future: rate attendance system)
 *  5. Compare  — this period vs last period, DeltaBadge
 *  6. Export   — CSV of daily records for the selected period
 *  7. Remind   — next class strip (today's classes from class_periods)
 *  8. Schedule — 30-day heatmap
 */

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  FileDown,
  AlertTriangle,
  Clock,
  MapPin,
  User,
  Loader2,
  Pencil,
  CheckCircle2,
  TrendingUp,
  TrendingDown,
  XCircle,
  BookOpen,
  Search,
} from "lucide-react";
import { getAuthHeaders, cn } from "@/lib/utils";
import { ToggleGroup, ToggleButton } from "@/components/ui/toggle";
import { useExport } from "@/hooks/useExport";
import { DeltaBadge } from "@/components/shared/DeltaBadge";
import { MiniSparkline } from "@/components/shared/MiniSparkline";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { Skeleton } from "@/components/ui/skeleton";
import { useUIStore } from "@/stores/uiStore";
import { PERIOD_OPTIONS } from "@/lib/period";
import type { PeriodKey } from "@/lib/period";
import { AttendanceNextPeriodRadar } from "@/components/student/AttendanceNextPeriodRadar";
import { StatusCalendar } from "@/components/shared/StatusCalendar";
import { AttendanceThresholdMeter } from "@/components/student/AttendanceThresholdMeter";
import { StudentAttendanceLogs } from "@/components/student/StudentAttendanceLogs";
import { StudentSubjectAttendance } from "@/components/student/StudentSubjectAttendance";
import { ErrorRecoveryBanner } from "@/components/shared/ErrorRecoveryBanner";
import {
  useEntityInspector,
  EntityInspectorPanel,
} from "@/components/shared/useEntityInspector";
import {
  KVPairs,
  Timeline,
  ActionRow,
  InspectorButton,
  type EntityInspection,
} from "@/components/shared/EntityInspector";

function StatusBadge({
  text,
  tone,
}: {
  text: string;
  tone?: "ok" | "warn" | "danger" | "neutral";
}) {
  const cls: Record<string, string> = {
    ok: "bg-action-success/10 text-action-success border border-action-success/25",
    warn: "bg-action-warning/10 text-action-warning border border-action-warning/25",
    danger:
      "bg-action-danger/10 text-action-danger border border-action-danger/25",
    neutral: "bg-bg-elevated text-text-muted border border-border",
  };
  const t = tone ?? "neutral";
  return (
    <span
      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase ${cls[t]}`}
    >
      {text}
    </span>
  );
}

/** Build an EntityInspection for a single attendance day entry. */
function buildAttendanceInspection(
  date: string,
  status: string | null,
  nextClasses: Array<{
    periodNo: number;
    start: string;
    end: string;
    hall: string;
    faculty: string;
    subject: string | null;
  }>,
): EntityInspection {
  const isPresent =
    status?.toUpperCase() === "PRESENT" || status?.toUpperCase() === "IN";
  const isAbsent =
    status?.toUpperCase() === "ABSENT" || status?.toUpperCase() === "OUT";
  const tone = isPresent ? "ok" : isAbsent ? "danger" : "neutral";

  const sections: EntityInspection["sections"] = [
    {
      title: "Overview",
      content: (
        <KVPairs
          items={[
            {
              label: "Date",
              value: new Date(date + "T00:00:00").toLocaleDateString(),
            },
            { label: "Status", value: status?.toUpperCase() ?? "UNMARKED" },
            {
              label: "Day of week",
              value: new Date(date + "T00:00:00").toLocaleDateString(
                undefined,
                { weekday: "long" },
              ),
            },
          ]}
        />
      ),
    },
  ];

  // Context: scheduled classes for that day
  if (nextClasses.length > 0) {
    sections.push({
      title: "Scheduled classes",
      collapsible: true,
      content: (
        <div className="space-y-1.5 text-xs">
          {nextClasses.map((c, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="font-medium">P{c.periodNo}</span>
              <span className="text-text-muted">
                {c.start}–{c.end}
              </span>
              <span className="text-text-muted">{c.faculty}</span>
              <span className="text-text-muted">{c.hall}</span>
              {c.subject ? (
                <Link
                  href={`/student/subject/${encodeURIComponent(c.subject)}`}
                  className="text-action-primary hover:underline"
                >
                  {c.subject} →
                </Link>
              ) : null}
            </div>
          ))}
        </div>
      ),
    });
  }

  // Actions: student can dispute this day
  sections.push({
    title: "Actions",
    content: (
      <ActionRow>
        <InspectorButton href="/student/attendance" variant="primary">
          File dispute for this day
        </InspectorButton>
      </ActionRow>
    ),
  });

  return {
    kind: "attendance",
    title: new Date(date + "T00:00:00").toLocaleDateString(undefined, {
      weekday: "short",
      day: "numeric",
      month: "short",
    }),
    subtitle: date,
    status: (
      <StatusBadge text={status?.toUpperCase() ?? "UNMARKED"} tone={tone} />
    ),
    sections,
    detailHref: "/student/attendance",
    detailLabel: "All attendance",
  };
}

// ── Types from API ──────────────────────────────────────────────────────────

interface OverviewPayload {
  period: string;
  range: { from: string; to: string };
  summary: {
    present: number;
    absent: number;
    unmarked: number;
    total: number;
    pct: number;
  };
  prev: { present: number; absent: number; total: number; pct: number };
  delta: number;
  leave: { requests: number; active: number };
  condonation: { status: string; grounds: string; submittedPct: number } | null;
  openDisputes: number;
  daily: Array<{ date: string; status: string | null }>;
  nextClasses: Array<{
    periodNo: number;
    start: string;
    end: string;
    hall: string;
    faculty: string;
    subject: string | null;
  }>;
  flexibleToday: Array<{
    date: string;
    start: string;
    end: string;
    hall: string;
    type: string;
  }>;
}

const PERIOD_KEYS: PeriodKey[] = PERIOD_OPTIONS.map((o) => o.key);

// ── Component ───────────────────────────────────────────────────────────────

export function StudentAttendancePage() {
  const { exportCSV } = useExport();
  const { addToast } = useUIStore();
  const { inspection, inspect, closeInspection } = useEntityInspector();

  const [period, setPeriod] = useState<PeriodKey>("this-month");
  // The calendar's displayed month (YYYY-MM). Defaults to the month implied
  // by the selected period tab, but is also driven directly by the
  // calendar's own prev/next chevrons — so the month is fully reactive and
  // auto-updates when a tab or chevron changes it.
  const monthFor = useCallback((key: PeriodKey) => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const isPast = key === "last-week" || key === "last-month";
    const d = isPast
      ? new Date(now.getFullYear(), now.getMonth() - 1, 1)
      : new Date();
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  }, []);
  const [month, setMonth] = useState(() => monthFor("this-month"));
  const [selectedDay, setSelectedDay] = useState(() =>
    new Date().toISOString().slice(0, 10),
  );
  // Config-driven eligibility threshold (never hardcode 75%).
  const [targetPct, setTargetPct] = useState<number | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/student/attendance/threshold", {
      headers: getAuthHeaders(),
      cache: "no-store",
    })
      .then((r) => r.json())
      .then((b) => {
        const value = b?.data?.verdict?.eligibleMinPct ?? b?.data?.targetPct;
        if (!cancelled && value != null && Number.isFinite(Number(value))) {
          setTargetPct(Number(value));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  // Keep the focused day inside the active month whenever the month changes
  // (tab switch or chevron nav) so the calendar lands on that month.
  useEffect(() => {
    setSelectedDay((prev) => {
      const [yy, mm] = month.split("-").map(Number);
      const inMonth = prev.slice(0, 7) === month;
      if (inMonth) return prev;
      const day = Number(prev.slice(8, 10)) || 1;
      const lastDay = new Date(yy, mm, 0).getDate();
      return `${month}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
    });
  }, [month]);
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Dispute / mark-present form
  const [showDispute, setShowDispute] = useState(false);
  const [disputeDate, setDisputeDate] = useState("");
  const [disputeReason, setDisputeReason] = useState("");
  const [submittingDispute, setSubmittingDispute] = useState(false);

  // Leave submission form
  const [showLeave, setShowLeave] = useState(false);
  const [leaveFrom, setLeaveFrom] = useState("");
  const [leaveTo, setLeaveTo] = useState("");
  const [leaveReason, setLeaveReason] = useState("");
  const [leaveType, setLeaveType] = useState("PERSONAL");
  const [submittingLeave, setSubmittingLeave] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/student/attendance/overview?period=${period}&month=${month}`,
        {
          headers: getAuthHeaders(),
          cache: "no-store",
        },
      );
      const body = await res.json().catch(() => null);
      if (!res.ok || body?.data == null) {
        throw new Error(body?.error?.message ?? `HTTP ${res.status}`);
      }
      setData(body.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load attendance");
    } finally {
      setLoading(false);
    }
  }, [period, month]);

  useEffect(() => {
    void load();
  }, [load]);

  // ── Derived ─────────────────────────────────────────────────────────────

  const s = data?.summary;
  const dailySeries = useMemo(
    () =>
      (data?.daily ?? []).map((d) =>
        d.status
          ? d.status.toUpperCase() === "ABSENT" || d.status === "ABSENT"
            ? 1
            : 0
          : 0.5,
      ),
    [data],
  );
  const dailyCounts = useMemo(
    () =>
      (data?.daily ?? []).map((d) => {
        if (d.status === null) return 0;
        return d.status.toUpperCase() === "PRESENT" || d.status === "IN"
          ? 1
          : -1;
      }),
    [data],
  );

  const handleExport = () => {
    if (!data) return;
    exportCSV(
      data.daily.map((d) => ({
        date: d.date,
        status: d.status ?? "UNMARKED",
      })),
      [
        { key: "date", header: "Date" },
        { key: "status", header: "Status" },
      ],
      `attendance_${period}.csv`,
    );
  };

  const handleDispute = async () => {
    if (!disputeDate || !disputeReason) {
      addToast({
        variant: "warning",
        title: "Missing fields",
        message: "Select a date and enter a reason.",
      });
      return;
    }
    setSubmittingDispute(true);
    try {
      const res = await fetch("/api/student/attendance/dispute", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ date: disputeDate, reason: disputeReason }),
      });
      const body = await res.json().catch(() => null);
      if (res.ok) {
        addToast({
          variant: "success",
          title: "Dispute filed",
          message: "Your dispute has been sent to the faculty inbox.",
        });
        setShowDispute(false);
        setDisputeDate("");
        setDisputeReason("");
      } else {
        addToast({
          variant: "error",
          title: "Dispute failed",
          message: body?.error?.message ?? "Could not file dispute.",
        });
      }
    } catch {
      addToast({
        variant: "error",
        title: "Dispute failed",
        message: "Network error — please try again.",
      });
    } finally {
      setSubmittingDispute(false);
    }
  };

  const handleLeave = async () => {
    if (!leaveFrom || !leaveTo || leaveReason.length < 5) {
      addToast({
        variant: "warning",
        title: "Missing fields",
        message: "Set dates and enter a reason (min 5 chars).",
      });
      return;
    }
    setSubmittingLeave(true);
    try {
      const res = await fetch("/api/student/leave", {
        method: "POST",
        headers: { ...getAuthHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          fromTs: leaveFrom,
          toTs: leaveTo,
          reason: leaveReason,
          reasonType: leaveType,
        }),
      });
      const body = await res.json().catch(() => null);
      if (res.ok) {
        addToast({
          variant: "success",
          title: "Leave submitted",
          message: "Sent to your warden for approval.",
        });
        setShowLeave(false);
        setLeaveFrom("");
        setLeaveTo("");
        setLeaveReason("");
        setLeaveType("PERSONAL");
        void load(); // refresh leave counts
      } else {
        addToast({
          variant: "error",
          title: "Leave failed",
          message: body?.error?.message ?? "Could not submit leave request.",
        });
      }
    } catch {
      addToast({
        variant: "error",
        title: "Leave failed",
        message: "Network error — please try again.",
      });
    } finally {
      setSubmittingLeave(false);
    }
  };

  // Next class in 15-min window
  const nowStr = useMemo(() => new Date().toTimeString().slice(0, 5), []);
  const nextClass = useMemo(() => {
    const classes = data?.nextClasses ?? [];
    return classes.find((c) => c.start > nowStr) ?? null;
  }, [data, nowStr]);

  // ── Render ──────────────────────────────────────────────────────────────

  return (
    <WidgetBoundary name="StudentAttendancePage" resetKey={period}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-action-primary shrink-0" />
            <div>
              <h1 className="text-lg font-bold text-text-primary">
                My Attendance
              </h1>
              <p className="text-xs text-text-muted">
                See · Edit · Dispute · Compare · Export · Remind
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              disabled={!data || data.daily.length === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-bg-surface border border-border px-3 py-1.5 text-xs font-medium text-text-secondary hover:text-text-primary hover:border-action-primary/40 disabled:opacity-40 transition"
            >
              <FileDown className="h-4 w-4" /> Export
            </button>
          </div>
        </div>

        {/* Period selector — the tabs drive both the KPI period AND the
            calendar month, so switching a tab re-fetches and re-renders the
            calendar on that tab's month (today/this-week/this-month → this
            month; last-week/last-month → last month). */}
        <ToggleGroup
          value={period}
          onValueChange={(val) => {
            if (val) {
              const key = val as PeriodKey;
              setPeriod(key);
              setMonth(monthFor(key));
            }
          }}
          className="flex-wrap gap-1.5"
        >
          {PERIOD_KEYS.map((key) => {
            const opt = PERIOD_OPTIONS.find((o) => o.key === key);
            return (
              <ToggleButton
                key={key}
                value={key}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                  period === key
                    ? "bg-action-primary text-white"
                    : "bg-bg-elevated text-text-secondary border border-border hover:bg-bg-surface",
                )}
              >
                {opt?.label ?? key}
              </ToggleButton>
            );
          })}
        </ToggleGroup>

        {/* Loading */}
        {loading && !data && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-20 rounded-xl" />
              ))}
            </div>
            <Skeleton className="h-40 rounded-xl" />
          </div>
        )}

        {/* Error */}
        {error && !loading && (
          <ErrorRecoveryBanner
            error={error}
            onRetry={() => void load()}
            safeHomeHref="/student"
            safeHomeLabel="Back to Student Home"
          />
        )}

        {/* Data */}
        {data && s && !loading && (
          <>
            {targetPct != null && (
              <AttendanceNextPeriodRadar
                overallAttended={s.present}
                overallTotal={s.total}
                thresholdPct={targetPct}
                upcomingPeriods={(data.nextClasses ?? [])
                  .filter((c) => !c.end || c.end > nowStr)
                  .map((c, idx) => ({
                    id: `p-${c.periodNo ?? idx}`,
                    periodNumber: c.periodNo ?? idx + 1,
                    subjectCode: c.subject ?? "CLASS",
                    subjectName: c.subject ?? "Scheduled Class",
                    facultyName: c.faculty ?? null,
                    roomNumber: c.hall ?? null,
                    startTime: c.start,
                    endTime: c.end,
                    status: "scheduled" as const,
                  }))}
              />
            )}
            {/* KPI row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* This period */}
              <div className="rounded-xl border border-border bg-bg-elevated p-4">
                <p className="text-xs text-text-muted uppercase tracking-wide">
                  Attendance
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-3xl font-bold text-text-primary tabular-nums">
                    {s.pct}%
                  </span>
                  {data.prev.total > 0 && (
                    <DeltaBadge
                      value={s.pct}
                      reference={data.prev.pct}
                      label="vs prev"
                    />
                  )}
                </div>
                <p className="text-xs text-text-muted mt-1">
                  {s.present} present · {s.absent} absent · {s.unmarked}{" "}
                  unmarked
                </p>
              </div>

              {/* Previous period */}
              <div className="rounded-xl border border-border bg-bg-elevated p-4">
                <p className="text-xs text-text-muted uppercase tracking-wide">
                  Last period
                </p>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-3xl font-bold text-text-secondary tabular-nums">
                    {data.prev.pct}%
                  </span>
                  {data.delta > 0 && (
                    <span className="inline-flex items-center text-xs text-action-success">
                      <TrendingUp className="h-3.5 w-3.5" /> +{data.delta}
                    </span>
                  )}
                  {data.delta < 0 && (
                    <span className="inline-flex items-center text-xs text-action-danger">
                      <TrendingDown className="h-3.5 w-3.5" /> {data.delta}
                    </span>
                  )}
                </div>
                <p className="text-xs text-text-muted mt-1">
                  {data.prev.present} present · {data.prev.absent} absent
                </p>
              </div>

              {/* 30-day sparkline */}
              <div className="rounded-xl border border-border bg-bg-elevated p-4">
                <p className="text-xs text-text-muted uppercase tracking-wide">
                  Last 30 days
                </p>
                <div className="mt-2">
                  <MiniSparkline data={dailyCounts} width={160} height={40} />
                </div>
                <p className="text-[10px] text-text-muted mt-1">
                  Green = present · Red = absent
                </p>
              </div>
            </div>

            {/* Config-driven threshold cushion meter (real present/total) */}
            {targetPct != null && (
              <div className="rounded-xl border border-border bg-bg-elevated p-4">
                <AttendanceThresholdMeter
                  attended={s.present}
                  total={s.total}
                  targetPct={targetPct}
                />
              </div>
            )}

            {/* Subject-wise attendance */}
            <StudentSubjectAttendance />

            {/* Leave / Condonation / Disputes status strip */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Active leave */}
              <div className="rounded-xl border border-border bg-bg-elevated p-4">
                <p className="text-xs text-text-muted uppercase tracking-wide">
                  Leave requests
                </p>
                <div className="mt-1">
                  <span
                    className={`text-3xl font-bold tabular-nums ${
                      (data.leave?.active ?? 0) > 0
                        ? "text-action-warning"
                        : "text-text-primary"
                    }`}
                  >
                    {data.leave?.active ?? 0}
                  </span>
                  <span className="text-xs text-text-muted ml-2">active</span>
                </div>
                <p className="text-xs text-text-muted mt-1">
                  {data.leave?.requests ?? 0} total this period
                  {(data.leave?.active ?? 0) > 0 &&
                    " · awaiting warden/parent approval"}
                </p>
              </div>

              {/* Condonation status */}
              <div className="rounded-xl border border-border bg-bg-elevated p-4">
                <p className="text-xs text-text-muted uppercase tracking-wide">
                  Condonation
                </p>
                {data.condonation ? (
                  <div className="mt-1">
                    <span
                      className={`text-lg font-semibold ${
                        data.condonation.status === "APPROVED"
                          ? "text-action-success"
                          : data.condonation.status === "REJECTED"
                            ? "text-action-danger"
                            : "text-action-warning"
                      }`}
                    >
                      {data.condonation.status.replace(/_/g, " ")}
                    </span>
                    <p className="text-xs text-text-muted mt-1">
                      {data.condonation.grounds.toLowerCase()} ·{" "}
                      {data.condonation.submittedPct}%
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-text-muted mt-2">
                    No condonation filed
                  </p>
                )}
              </div>

              {/* Open disputes */}
              <div className="rounded-xl border border-border bg-bg-elevated p-4">
                <p className="text-xs text-text-muted uppercase tracking-wide">
                  Open disputes
                </p>
                <div className="mt-1">
                  <span
                    className={`text-3xl font-bold tabular-nums ${
                      (data.openDisputes ?? 0) > 0
                        ? "text-action-warning"
                        : "text-text-primary"
                    }`}
                  >
                    {data.openDisputes ?? 0}
                  </span>
                </div>
                <p className="text-xs text-text-muted mt-1">
                  {(data.openDisputes ?? 0) > 0
                    ? "Awaiting faculty review"
                    : "No open disputes"}
                </p>
              </div>
            </div>

            {/* Reactive monthly calendar — replaces the white-circle 30-day map */}
            <div className="rounded-xl border border-border bg-bg-elevated p-4">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-medium text-text-muted">
                  Daily status —{" "}
                  {new Date(month + "-01T00:00:00").toLocaleString("en", {
                    month: "long",
                    year: "numeric",
                  })}
                </p>
                <p className="text-[10px] text-text-muted">
                  Click a day to inspect · use ←/→ or the tabs to change the
                  month
                </p>
              </div>
              <StatusCalendar
                month={month}
                onMonthChange={setMonth}
                selected={selectedDay}
                onSelect={setSelectedDay}
                statusOf={(iso) => {
                  const rec = data?.daily.find((d) => d.date === iso);
                  const status = rec?.status?.toUpperCase();
                  if (status === "PRESENT" || status === "IN")
                    return {
                      status: "present",
                      title: `Marked present on ${iso}`,
                    };
                  if (status === "ABSENT" || status === "OUT")
                    return {
                      status: "absent",
                      title: `Marked absent on ${iso}`,
                    };
                  if (rec && rec.status !== null)
                    return {
                      status: "unmarked",
                      title: `Recorded (${rec.status}) on ${iso}`,
                    };
                  if (!rec) return { status: "none" };
                  return {
                    status: "unmarked",
                    title: `No attendance recorded for ${iso}`,
                  };
                }}
              />
            </div>

            {/* Today's schedule strip */}
            <div className="rounded-xl border border-border bg-bg-elevated p-4">
              <div className="flex items-center justify-between mb-3">
                <p className="text-xs font-medium text-text-muted flex items-center gap-1.5">
                  <BookOpen className="h-3.5 w-3.5" /> Today&apos;s schedule
                </p>
                {nextClass && (
                  <p className="text-xs text-action-success flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    Next: {nextClass.start}–{nextClass.end} ·{" "}
                    {nextClass.faculty}
                  </p>
                )}
              </div>
              {(data.nextClasses?.length ?? 0) > 0 ? (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {(data.nextClasses ?? []).map((c) => {
                    const hasSubject = !!c.subject;
                    const CardBody = (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-text-primary">
                            P{c.periodNo}
                          </span>
                          <span className="text-text-muted tabular-nums">
                            {c.start}–{c.end}
                          </span>
                        </div>
                        <p className="text-text-secondary mt-1 flex items-center gap-1">
                          <User className="h-4 w-4" /> {c.faculty}
                        </p>
                        <p className="text-text-muted flex items-center gap-1">
                          <MapPin className="h-4 w-4" /> {c.hall || "TBA"}
                        </p>
                        {hasSubject && (
                          <p className="mt-1.5 text-[11px] font-medium text-action-primary">
                            {c.subject} · view subject →
                          </p>
                        )}
                      </>
                    );
                    return (
                      <div
                        key={c.periodNo}
                        className="min-w-[140px] flex-shrink-0"
                      >
                        {hasSubject ? (
                          <Link
                            href={`/student/subject/${encodeURIComponent(c.subject!)}`}
                            className={cn(
                              "block rounded-lg border px-3 py-2 text-xs transition-colors hover:border-action-primary/50",
                              c.start === nowStr
                                ? "border-action-primary bg-action-primary/10"
                                : "border-border bg-bg-base",
                            )}
                          >
                            {CardBody}
                          </Link>
                        ) : (
                          <div
                            className={cn(
                              "rounded-lg border px-3 py-2 text-xs",
                              c.start === nowStr
                                ? "border-action-primary bg-action-primary/10"
                                : "border-border bg-bg-base",
                            )}
                          >
                            {CardBody}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-text-muted">
                  No classes scheduled today.
                </p>
              )}
              {(data.flexibleToday?.length ?? 0) > 0 && (
                <div className="mt-3 pt-3 border-t border-border">
                  <p className="text-[10px] uppercase tracking-wide text-action-warning mb-1.5">
                    Flexible overrides
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {(data.flexibleToday ?? []).map((f, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1 rounded-full bg-action-warning/10 border border-action-warning/30 px-2 py-0.5 text-xs text-action-warning"
                      >
                        {f.type} · {f.start}–{f.end} · {f.hall}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Dispute / mark-present */}
            <div className="rounded-xl border border-border bg-bg-elevated p-4">
              <button
                type="button"
                onClick={() => setShowDispute((v) => !v)}
                className="flex items-center gap-2 text-sm font-medium text-text-primary hover:text-action-primary"
              >
                <Pencil className="h-4 w-4" />
                {showDispute ? "Hide" : "Mark present / Dispute a day"}
              </button>

              {showDispute && (
                <div className="mt-3 space-y-2">
                  <div>
                    <label className="text-xs text-text-muted block mb-1">
                      Date
                    </label>
                    <input
                      type="date"
                      value={disputeDate}
                      onChange={(e) => setDisputeDate(e.target.value)}
                      className="surface-card w-full bg-bg-base px-3 py-2 text-xs text-text-primary focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="text-xs text-text-muted block mb-1">
                      Reason (required)
                    </label>
                    <textarea
                      value={disputeReason}
                      onChange={(e) =>
                        setDisputeReason(e.target.value.slice(0, 280))
                      }
                      placeholder="e.g. I was in Physics 10–11 on Tuesday but marked absent"
                      rows={2}
                      className="surface-card w-full bg-bg-base px-3 py-2 text-xs text-text-primary focus:outline-none resize-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleDispute()}
                    disabled={submittingDispute}
                    className="w-full rounded-lg bg-action-primary px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    {submittingDispute
                      ? "Filing…"
                      : "File dispute → Faculty inbox"}
                  </button>
                </div>
              )}
            </div>

            {/* New leave request */}
            <div className="rounded-xl border border-border bg-bg-elevated p-4">
              <button
                type="button"
                onClick={() => setShowLeave((v) => !v)}
                className="flex items-center gap-2 text-sm font-medium text-text-primary hover:text-action-primary"
              >
                <AlertTriangle className="h-4 w-4 text-action-warning" />
                {showLeave
                  ? "Hide"
                  : "Apply for leave (sick / home / personal)"}
              </button>

              {showLeave && (
                <div className="mt-3 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-xs text-text-muted block mb-1">
                        From
                      </label>
                      <input
                        type="datetime-local"
                        value={leaveFrom}
                        onChange={(e) => setLeaveFrom(e.target.value)}
                        className="surface-card w-full bg-bg-base px-3 py-2 text-xs text-text-primary focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-text-muted block mb-1">
                        To
                      </label>
                      <input
                        type="datetime-local"
                        value={leaveTo}
                        onChange={(e) => setLeaveTo(e.target.value)}
                        className="surface-card w-full bg-bg-base px-3 py-2 text-xs text-text-primary focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-text-muted block mb-1">
                      Leave type
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        "MEDICAL",
                        "HOME",
                        "PERSONAL",
                        "INSTITUTIONAL",
                        "EMERGENCY",
                      ].map((t) => (
                        <button
                          key={t}
                          type="button"
                          onClick={() => setLeaveType(t)}
                          className={cn(
                            "rounded-full px-2.5 py-1 text-xs font-medium border transition",
                            leaveType === t
                              ? "bg-action-primary text-white border-action-primary"
                              : "bg-bg-elevated text-text-muted border-border hover:border-action-primary",
                          )}
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="text-xs text-text-muted block mb-1">
                      Reason (min 5 chars)
                    </label>
                    <textarea
                      value={leaveReason}
                      onChange={(e) =>
                        setLeaveReason(e.target.value.slice(0, 500))
                      }
                      placeholder="e.g. Hospital admission — doctor's certificate attached"
                      rows={2}
                      className="surface-card w-full bg-bg-base px-3 py-2 text-xs text-text-primary focus:outline-none resize-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleLeave()}
                    disabled={submittingLeave}
                    className="w-full rounded-lg bg-action-warning/90 px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    {submittingLeave
                      ? "Submitting…"
                      : "Submit leave request → Warden"}
                  </button>
                </div>
              )}
              {/* Evidence log — immutable RFID records with reader + verification */}
              <StudentAttendanceLogs />
            </div>
          </>
        )}
      </div>
      <EntityInspectorPanel inspection={inspection} onClose={closeInspection} />
    </WidgetBoundary>
  );
}

export default StudentAttendancePage;
