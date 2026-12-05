"use client";

/**
 * AcademicCommandCentre — the advanced, evidence-only student dashboard.
 *
 * Every number on this screen comes from /api/student/insights, which reads
 * the authenticated student's own rows. There are no fabricated metrics and
 * no cross-student data: if a source table is empty the panel says so instead
 * of inventing a value.
 *
 * Layout (full mode):
 *   1. Identity strip + freshness + CSV export of the deadline list
 *   2. Command KPI row — attendance, academic average, dues, next deadline
 *   3. Attendance runway — ring, safe-skips cushion, six-month trend,
 *      weekday pattern and a 26-week daily heatmap
 *   4. Academic picture — subject risk matrix, exam-type mix, term trend
 *   5. Today — timetable periods + approved flexible sessions
 *   6. Deadlines — one priority-sorted action list
 *   7. Money + extras — fee breakdown, next exam, library, achievements
 *
 * Compact mode renders only the KPI row, the risk matrix and the top
 * deadlines, for embedding on the main student dashboard.
 */

import { useMemo } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Award,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  Flame,
  GraduationCap,
  IndianRupee,
  Inbox,
  Library,
  Loader2,
  RefreshCw,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Minus,
  Wallet,
} from "lucide-react";
import { useApiResource } from "@/hooks/useApiResource";
import { computeAttendanceCushion } from "@/lib/attendance-schedule-math";

// ── Payload contract (mirrors src/app/api/student/insights/route.ts) ────────

type Trend = "up" | "down" | "flat";
type DayStatus = "present" | "absent" | "unmarked";

export interface InsightsPayload {
  success: boolean;
  data: {
    generatedAt: string;
    identity: {
      name: string;
      rollNo: string | null;
      branch: string | null;
      section: string | null;
      semester: number | null;
      regulation: string | null;
      hostelBlock: string | null;
      isResidential: boolean;
    };
    academic: {
      attendancePct: number | null;
      attendedClasses: number;
      totalClasses: number;
      duesBalanceInr: number;
      disciplinaryClearance: boolean | null;
    };
    attendance: {
      overall: { present: number; absent: number; total: number; pct: number | null };
      daily: Array<{ date: string; status: DayStatus }>;
      monthly: Array<{ month: string; total: number; present: number; pct: number }>;
      weekday: Array<{ dow: number; label: string; total: number; present: number; pct: number }>;
      streaks: { current: number; best: number };
      todayStatus: DayStatus;
      timetable: {
        periods: Array<{
          period_no: number;
          start: string;
          end: string;
          hall: string;
          faculty: string;
          subject: string | null;
        }>;
        flexibleToday: Array<{ type: string; start: string; end: string; hall: string }>;
      };
    };
    marks: {
      overallPct: number | null;
      publishedCount: number;
      subjects: Array<{
        code: string;
        averagePct: number;
        assessments: number;
        latestPublishedAt: string | null;
        trend: Trend;
      }>;
      byExamType: Array<{ examType: string; averagePct: number; count: number }>;
      terms: Array<{ label: string; averagePct: number; count: number }>;
      bestSubject: { code: string; averagePct: number } | null;
      weakestSubject: { code: string; averagePct: number } | null;
    };
    deadlines: Array<{
      id: string;
      kind: "assignment" | "fee" | "exam" | "pass" | "library";
      title: string;
      detail: string;
      dueAt: string;
      daysLeft: number | null;
      status: string;
      priority: "high" | "medium" | "low";
      href: string;
    }>;
    fees: {
      totalBilled: number;
      totalPaid: number;
      totalDue: number;
      byType: Array<{ feeType: string; amount: number; paid: number; due: number }>;
    };
    exams: {
      next: { date: string; label: string; subject: string | null } | null;
      upcoming: Array<{ date: string; label: string; subject: string | null }>;
    };
    achievements: {
      count: number;
      latest: Array<{ code: string; title: string; tier: string; earnedAt: string }>;
    };
    library: {
      active: number;
      overdue: number;
      items: Array<{ id: string; title: string; dueAt: string | null; status: string }>;
    };
  };
}

// ── Small presentation helpers ─────────────────────────────────────────────

function inr(value: number): string {
  return `₹${Math.round(value).toLocaleString("en-IN")}`;
}

function dayLabel(days: number | null): string {
  if (days === null) return "—";
  if (days === 0) return "Today";
  if (days === 1) return "Tomorrow";
  if (days < 0) return `${Math.abs(days)}d overdue`;
  return `${days}d left`;
}

function shortDate(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function clockLabel(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const TONE = {
  success: "text-action-success",
  warning: "text-action-warning",
  danger: "text-action-danger",
  info: "text-action-info",
  neutral: "text-text-muted",
} as const;

function TrendIcon({ trend }: { trend: Trend }) {
  const cls = trend === "up" ? TONE.success : trend === "down" ? TONE.danger : TONE.neutral;
  const Icon = trend === "up" ? TrendingUp : trend === "down" ? TrendingDown : Minus;
  return <Icon className={`h-3.5 w-3.5 ${cls}`} aria-label={trend} />;
}

function RiskChip({ pct, threshold }: { pct: number; threshold: number }) {
  const tone =
    pct >= threshold
      ? "bg-emerald-500/10 text-emerald-700 border-emerald-500/25"
      : pct >= threshold - 10
        ? "bg-amber-500/10 text-amber-700 border-amber-500/25"
        : "bg-rose-500/10 text-rose-700 border-rose-500/25";
  const label = pct >= threshold ? "On track" : pct >= threshold - 10 ? "At risk" : "Critical";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${tone}`}
    >
      {label}
    </span>
  );
}

function SectionCard({
  title,
  icon: Icon,
  action,
  children,
  className = "",
}: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`rounded-2xl border border-border bg-bg-surface p-4 shadow-sm sm:p-5 ${className}`}
    >
      <header className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-text-primary">
          <Icon className="h-4 w-4 text-action-primary" />
          {title}
        </h2>
        {action}
      </header>
      {children}
    </section>
  );
}

function EmptyLine({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 rounded-xl border border-dashed border-border bg-bg-elevated px-3 py-4 text-xs text-text-muted">
      <Inbox className="h-4 w-4 shrink-0" />
      <span>{children}</span>
    </div>
  );
}

/** Circular percentage gauge — pure SVG, themed with currentColor. */
function Gauge({ pct, threshold }: { pct: number; threshold: number }) {
  const size = 108;
  const stroke = 9;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = circumference - (clamped / 100) * circumference;
  const tone = pct >= threshold ? TONE.success : pct >= threshold - 10 ? TONE.warning : TONE.danger;

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" role="img" aria-label={`Attendance ${pct}%`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          className="text-border"
          stroke="currentColor"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className={`${tone} transition-[stroke-dashoffset] duration-700`}
          stroke="currentColor"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xl font-bold tabular-nums text-text-primary">{pct.toFixed(1)}%</span>
        <span className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
          attendance
        </span>
      </div>
    </div>
  );
}

/** 26-week daily attendance heatmap (columns = weeks, rows = weekday). */
function AttendanceHeatmap({ daily }: { daily: Array<{ date: string; status: DayStatus }> }) {
  const weeks = useMemo(() => {
    const byDate = new Map(daily.map((d) => [d.date, d.status]));
    const cells: Array<Array<{ date: string; status: DayStatus }>> = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Walk back to the Monday of the current week, then 25 more weeks.
    const end = new Date(today);
    const dow = (end.getDay() + 6) % 7; // Mon = 0
    end.setDate(end.getDate() + (6 - dow));

    for (let w = 25; w >= 0; w -= 1) {
      const column: Array<{ date: string; status: DayStatus }> = [];
      for (let d = 0; d < 7; d += 1) {
        const day = new Date(end);
        day.setDate(end.getDate() - w * 7 - (6 - d));
        const iso = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(
          day.getDate(),
        ).padStart(2, "0")}`;
        const future = day.getTime() > today.getTime();
        column.push({
          date: iso,
          status: future ? "unmarked" : (byDate.get(iso) ?? "unmarked"),
        });
      }
      cells.push(column);
    }
    return cells;
  }, [daily]);

  const colour = (status: DayStatus) =>
    status === "present"
      ? "bg-emerald-500/80"
      : status === "absent"
        ? "bg-rose-500/80"
        : "bg-border/60";

  return (
    <div className="space-y-2">
      <div className="flex gap-1 overflow-x-auto pb-1">
        {weeks.map((column, wi) => (
          <div key={wi} className="flex flex-col gap-1">
            {column.map((cell) => (
              <span
                key={cell.date}
                title={`${cell.date} · ${cell.status}`}
                className={`h-2.5 w-2.5 rounded-[3px] ${colour(cell.status)}`}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-[10px] text-text-muted">
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-emerald-500/80" /> present
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-rose-500/80" /> absent
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-[3px] bg-border/60" /> no record
        </span>
      </div>
    </div>
  );
}

function MonthlyBars({
  monthly,
}: {
  monthly: Array<{ month: string; pct: number; total: number }>;
}) {
  if (monthly.length === 0) return <EmptyLine>No monthly attendance recorded yet.</EmptyLine>;
  return (
    <div className="flex items-end gap-2">
      {monthly.map((m) => (
        <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
          <span className="text-[10px] font-semibold tabular-nums text-text-secondary">{m.pct}%</span>
          <div className="flex h-20 w-full items-end rounded-md bg-bg-elevated">
            <div
              className={`w-full rounded-md ${m.pct >= 75 ? "bg-emerald-500/80" : m.pct >= 65 ? "bg-amber-500/80" : "bg-rose-500/80"}`}
              style={{ height: `${Math.max(4, Math.min(100, m.pct))}%` }}
            />
          </div>
          <span className="text-[10px] text-text-muted">{m.month.slice(5)}</span>
        </div>
      ))}
    </div>
  );
}

// ── Main component ─────────────────────────────────────────────────────────

export function AcademicCommandCentre({ compact = false }: { compact?: boolean }) {
  const { data, loading, error, refresh } = useApiResource<InsightsPayload>(
    "/api/student/insights",
    { ttlMs: 60_000 },
  );
  const insights = data?.data ?? null;

  const threshold = 75;
  const cushion = useMemo(
    () =>
      computeAttendanceCushion(
        insights?.attendance?.overall?.present ?? 0,
        insights?.attendance?.overall?.total ?? 0,
        threshold,
      ),
    [insights?.attendance?.overall?.present, insights?.attendance?.overall?.total],
  );

  if (loading && !insights) {
    return (
      <div className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-bg-surface p-6">
        <Loader2 className="h-6 w-6 animate-spin text-text-muted" />
        <p className="text-sm text-text-secondary">Building your academic command centre…</p>
      </div>
    );
  }

  if (!insights || error) {
    return (
      <div className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-bg-surface p-6 text-center">
        <AlertTriangle className="h-6 w-6 text-action-warning" />
        <p className="text-sm font-medium text-text-primary">Command centre unavailable</p>
        <p className="max-w-md text-xs text-text-muted">
          {error ?? "Your academic record could not be loaded right now."}
        </p>
        <button
          type="button"
          onClick={() => void refresh()}
          className="mt-1 inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-semibold text-text-primary hover:border-action-primary"
        >
          <RefreshCw className="h-3.5 w-3.5" /> Retry
        </button>
      </div>
    );
  }

  const {
    identity,
    // The remaining sub-blocks are guarded individually below (a partial/legacy
    // payload can legitimately omit any of them; they must not crash the page).
    deadlines: rawDeadlines,
  } = insights;
  // Every sub-block is guarded: a partial or legacy payload (or a stale cached
  // envelope missing a section) must degrade to an empty block, never crash the
  // whole command centre on `.slice` / `.length` / property reads.
  const deadlines = rawDeadlines ?? [];
  const attendance = insights.attendance ?? {
    overall: { present: 0, absent: 0, total: 0, pct: null },
    daily: [],
    monthly: [],
    weekday: [],
    streaks: { current: 0, best: 0 },
    todayStatus: "unmarked" as const,
    timetable: { periods: [], flexibleToday: [] },
  };
  const marks = insights.marks ?? {
    overallPct: null,
    publishedCount: 0,
    subjects: [],
    byExamType: [],
    terms: [],
    bestSubject: null,
    weakestSubject: null,
  };
  const fees = insights.fees ?? { totalBilled: 0, totalPaid: 0, totalDue: 0, byType: [] };
  const exams = insights.exams ?? { next: null, upcoming: [] };
  const library = insights.library ?? { active: 0, overdue: 0, items: [] };
  const achievements = insights.achievements ?? { count: 0, latest: [] };
  const academic = insights.academic ?? {
    attendancePct: null,
    attendedClasses: 0,
    totalClasses: 0,
    duesBalanceInr: 0,
    disciplinaryClearance: null,
  };
  const attendancePct = academic.attendancePct;
  const topDeadlines = deadlines.slice(0, compact ? 4 : deadlines.length);

  return (
    <div className="space-y-4">
      {/* ── 1. Identity strip (full mode) ─────────────────────────── */}
      {compact ? (
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-text-primary">Academic command centre</h2>
          <div className="flex items-center gap-2">
            <Link
              href="/student/academics"
              className="text-[11px] font-semibold text-action-primary hover:underline"
            >
              Open full view →
            </Link>
            <button
              type="button"
              onClick={() => void refresh()}
              className="rounded-lg border border-border p-1.5 text-text-muted hover:border-action-primary hover:text-text-primary"
              aria-label="Refresh academic command centre"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold text-text-primary">
            {identity.name}
            {identity.rollNo ? ` · ${identity.rollNo}` : ""}
          </h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-muted">
            <span>{identity.branch ?? "Branch not set"}</span>
            {identity.section && <span>· Section {identity.section}</span>}
            {identity.semester != null && <span>· Semester {identity.semester}</span>}
            {identity.regulation && <span>· {identity.regulation}</span>}
            {identity.isResidential && <span>· Hosteller{identity.hostelBlock ? ` (${identity.hostelBlock})` : ""}</span>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-text-muted">
            Updated {new Date(insights.generatedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
          </span>
          <button
            type="button"
            onClick={() => void refresh()}
            className="rounded-lg border border-border p-1.5 text-text-muted hover:border-action-primary hover:text-text-primary"
            aria-label="Refresh command centre"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      )}

      {/* ── 2. KPI row ────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-border bg-bg-surface p-4 shadow-sm">
          <div className="flex items-center justify-between text-text-muted">
            <span className="text-xs font-medium">Attendance</span>
            <GraduationCap className="h-4 w-4" />
          </div>
          <div className="mt-2 flex items-end gap-1.5">
            <span className="text-2xl font-semibold tabular-nums text-text-primary">
              {attendancePct != null ? `${attendancePct}%` : "—"}
            </span>
            {attendancePct != null && (
              <span
                className={`pb-1 text-[11px] font-semibold ${
                  attendancePct >= threshold ? TONE.success : TONE.danger
                }`}
              >
                {attendancePct >= threshold ? "safe" : `below ${threshold}%`}
              </span>
            )}
          </div>
          <p className="mt-2 text-[11px] text-text-muted">
            {academic.totalClasses > 0
              ? `${academic.attendedClasses}/${academic.totalClasses} classes · ${cushion.atRisk ? `${cushion.classesNeeded} needed to recover` : `${cushion.safeSkips} safe skips`}`
              : "No attendance recorded yet"}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-bg-surface p-4 shadow-sm">
          <div className="flex items-center justify-between text-text-muted">
            <span className="text-xs font-medium">Academic average</span>
            <BookOpen className="h-4 w-4" />
          </div>
          <div className="mt-2 flex items-end gap-1.5">
            <span className="text-2xl font-semibold tabular-nums text-text-primary">
              {marks?.overallPct != null ? `${marks.overallPct}%` : "—"}
            </span>
            {marks && marks.publishedCount > 0 && (
              <span className="pb-1 text-[11px] text-text-muted">
                {marks.publishedCount} published
              </span>
            )}
          </div>
          <p className="mt-2 text-[11px] text-text-muted">
            {marks?.bestSubject
              ? `Best: ${marks.bestSubject.code} (${marks.bestSubject.averagePct}%)`
              : "No published marks yet"}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-bg-surface p-4 shadow-sm">
          <div className="flex items-center justify-between text-text-muted">
            <span className="text-xs font-medium">Outstanding dues</span>
            <IndianRupee className="h-4 w-4" />
          </div>
          <div className="mt-2">
            <span
              className={`text-2xl font-semibold tabular-nums ${
                fees.totalDue > 0 ? TONE.danger : TONE.success
              }`}
            >
              {fees.totalBilled > 0 || fees.totalDue > 0 ? inr(fees.totalDue) : "—"}
            </span>
          </div>
          <p className="mt-2 text-[11px] text-text-muted">
            {fees.totalBilled > 0
              ? `${inr(fees.totalPaid)} paid of ${inr(fees.totalBilled)} billed`
              : "No fee ledger entries yet"}
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-bg-surface p-4 shadow-sm">
          <div className="flex items-center justify-between text-text-muted">
            <span className="text-xs font-medium">Next commitment</span>
            <Clock className="h-4 w-4" />
          </div>
          <div className="mt-2">
            {topDeadlines.length > 0 ? (
              <>
                <p className="truncate text-sm font-semibold text-text-primary">{topDeadlines[0].title}</p>
                <p className={`mt-0.5 text-[11px] font-semibold ${
                  topDeadlines[0].priority === "high" ? TONE.danger : topDeadlines[0].priority === "medium" ? TONE.warning : TONE.neutral
                }`}>
                  {dayLabel(topDeadlines[0].daysLeft)} · {topDeadlines[0].kind}
                </p>
              </>
            ) : (
              <p className="text-sm font-semibold text-text-muted">Nothing pending</p>
            )}
          </div>
          <p className="mt-2 text-[11px] text-text-muted">
            {deadlines.length > 0 ? `${deadlines.length} tracked item${deadlines.length === 1 ? "" : "s"}` : "No deadlines in the next 30 days"}
          </p>
        </div>
      </div>

      {/* ── 3 + 4. Attendance runway and academic picture ─────────── */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <SectionCard
          title="Attendance runway"
          icon={Activity}
          className="lg:col-span-3"
          action={
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-text-muted">
              <Flame className={`h-3.5 w-3.5 ${attendance?.streaks.current ? TONE.warning : ""}`} />
              {attendance?.streaks.current ?? 0}d streak
            </span>
          }
        >
          {attendance && attendance.overall.total > 0 ? (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-5">
                <Gauge pct={attendance.overall.pct ?? 0} threshold={threshold} />
                <div className="min-w-0 flex-1 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <p className="text-text-muted">Present</p>
                      <p className={`text-base font-semibold tabular-nums ${TONE.success}`}>
                        {attendance.overall.present}
                      </p>
                    </div>
                    <div>
                      <p className="text-text-muted">Absent</p>
                      <p className={`text-base font-semibold tabular-nums ${TONE.danger}`}>
                        {attendance.overall.absent}
                      </p>
                    </div>
                    <div>
                      <p className="text-text-muted">Safe skips</p>
                      <p className="text-base font-semibold tabular-nums text-text-primary">
                        {cushion.atRisk ? "0" : cushion.safeSkips}
                      </p>
                    </div>
                    <div>
                      <p className="text-text-muted">Classes to recover</p>
                      <p className="text-base font-semibold tabular-nums text-text-primary">
                        {cushion.atRisk ? cushion.classesNeeded : "—"}
                      </p>
                    </div>
                  </div>
                  <div
                    className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-[11px] ${
                      cushion.atRisk
                        ? "border-rose-500/25 bg-rose-500/10 text-rose-700"
                        : "border-emerald-500/25 bg-emerald-500/10 text-emerald-700"
                    }`}
                  >
                    {cushion.atRisk ? (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>
                      {cushion.atRisk
                        ? `Attend ${cushion.classesNeeded} consecutive class${cushion.classesNeeded === 1 ? "" : "es"} to clear the ${threshold}% gate.`
                        : `You can miss ${cushion.safeSkips} more class${cushion.safeSkips === 1 ? "" : "es"} and stay above ${threshold}%.`}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                  Six-month trend
                </p>
                <MonthlyBars monthly={attendance.monthly} />
              </div>

              <div>
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                  Day-of-week pattern (90 days)
                </p>
                {attendance.weekday.length > 0 ? (
                  <div className="space-y-1.5">
                    {attendance.weekday.map((day) => (
                      <div key={day.dow} className="flex items-center gap-2">
                        <span className="w-8 shrink-0 text-[10px] font-semibold text-text-muted">
                          {day.label}
                        </span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-bg-elevated">
                          <div
                            className={`h-full rounded-full ${day.pct >= threshold ? "bg-emerald-500/80" : day.pct >= 65 ? "bg-amber-500/80" : "bg-rose-500/80"}`}
                            style={{ width: `${Math.max(2, Math.min(100, day.pct))}%` }}
                          />
                        </div>
                        <span className="w-9 shrink-0 text-right text-[10px] tabular-nums text-text-secondary">
                          {day.pct}%
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <EmptyLine>No weekday pattern yet.</EmptyLine>
                )}
              </div>

              {!compact && (
                <div>
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                    Last 26 weeks
                  </p>
                  <AttendanceHeatmap daily={attendance.daily} />
                </div>
              )}
            </div>
          ) : (
            <EmptyLine>
              No attendance records yet. Your daily gate and class scans will build this runway.
            </EmptyLine>
          )}
        </SectionCard>

        <SectionCard title="Subject risk matrix" icon={BookOpen} className="lg:col-span-2">
          {marks && marks.subjects.length > 0 ? (
            <div className="space-y-4">
              <div className="space-y-2">
                {marks.subjects.map((subject) => (
                  <div
                    key={subject.code}
                    className="rounded-xl border border-border bg-bg-elevated px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-text-primary">
                        {subject.code}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums text-text-primary">
                        {subject.averagePct}%
                        <TrendIcon trend={subject.trend} />
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-border/50">
                      <div
                        className={`h-full rounded-full ${subject.averagePct >= 70 ? "bg-emerald-500/80" : subject.averagePct >= 50 ? "bg-amber-500/80" : "bg-rose-500/80"}`}
                        style={{ width: `${Math.max(2, Math.min(100, subject.averagePct))}%` }}
                      />
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <span className="text-[10px] text-text-muted">
                        {subject.assessments} assessment{subject.assessments === 1 ? "" : "s"}
                        {subject.latestPublishedAt
                          ? ` · latest ${shortDate(subject.latestPublishedAt)}`
                          : ""}
                      </span>
                      <RiskChip pct={subject.averagePct} threshold={70} />
                    </div>
                  </div>
                ))}
              </div>

              {marks.byExamType.length > 0 && (
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                    Exam-type mix
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {marks.byExamType.map((row) => (
                      <span
                        key={row.examType}
                        className="inline-flex items-center gap-1 rounded-full border border-border bg-bg-surface px-2 py-0.5 text-[10px] font-medium text-text-secondary"
                      >
                        {row.examType}
                        <span className="font-semibold text-text-primary">{row.averagePct}%</span>
                        <span className="text-text-muted">({row.count})</span>
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {marks.terms.length > 1 && (
                <div>
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                    Term trend
                  </p>
                  <div className="flex items-end gap-1.5">
                    {marks.terms.map((term) => (
                      <div key={term.label} className="flex flex-1 flex-col items-center gap-1">
                        <span className="text-[10px] font-semibold tabular-nums text-text-secondary">
                          {term.averagePct}%
                        </span>
                        <div className="flex h-12 w-full items-end rounded bg-bg-elevated">
                          <div
                            className="w-full rounded bg-action-primary/70"
                            style={{ height: `${Math.max(4, Math.min(100, term.averagePct))}%` }}
                          />
                        </div>
                        <span className="w-full truncate text-center text-[9px] text-text-muted" title={term.label}>
                          {term.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <EmptyLine>
              No published marks yet. Subject risk appears once faculty publish internal or semester results.
            </EmptyLine>
          )}
        </SectionCard>
      </div>

      {/* ── 5. Today's timetable ──────────────────────────────────── */}
      {!compact && (
        <SectionCard
          title="Today's classes"
          icon={CalendarClock}
          action={
            <Link href="/student/attendance-calendar" className="text-[11px] font-semibold text-action-primary hover:underline">
              Full calendar →
            </Link>
          }
        >
          {attendance && (attendance.timetable.periods.length > 0 || attendance.timetable.flexibleToday.length > 0) ? (
            <div className="space-y-2">
              {attendance.timetable.periods.map((period) => (
                <TimetableRow
                  key={`p-${period.period_no}-${period.start}`}
                  start={period.start}
                  end={period.end}
                  hall={period.hall}
                  title={period.subject ?? `Period ${period.period_no}`}
                  subtitle={period.faculty}
                  badge={`P${period.period_no}`}
                />
              ))}
              {attendance.timetable.flexibleToday.map((session, index) => (
                <TimetableRow
                  key={`f-${index}-${session.start}`}
                  start={session.start}
                  end={session.end}
                  hall={session.hall}
                  title={`${session.type} session`}
                  subtitle="Approved schedule change"
                  badge="FLEX"
                />
              ))}
            </div>
          ) : (
            <EmptyLine>
              No classes scheduled for today. Check the attendance calendar for the week ahead.
            </EmptyLine>
          )}
        </SectionCard>
      )}

      {/* ── 6. Deadline command list ──────────────────────────────── */}
      <SectionCard
        title="Deadline command list"
        icon={Clock}
        action={
          topDeadlines.length > 0 ? (
            <button
              type="button"
              onClick={() => exportDeadlines(topDeadlines, identity.rollNo)}
              className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-[11px] font-semibold text-text-primary hover:border-action-primary"
            >
              <Download className="h-3 w-3" /> CSV
            </button>
          ) : null
        }
      >
        {topDeadlines.length > 0 ? (
          <ul className="space-y-2">
            {topDeadlines.map((item) => (
              <li key={item.id}>
                <Link
                  href={item.href}
                  className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-bg-elevated px-3 py-2.5 transition hover:border-action-primary"
                >
                  <span
                    className={`h-8 w-1 shrink-0 rounded-full ${
                      item.priority === "high"
                        ? "bg-rose-500"
                        : item.priority === "medium"
                          ? "bg-amber-500"
                          : "bg-border-strong"
                    }`}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-text-primary">
                      {item.title}
                    </span>
                    <span className="block truncate text-[11px] text-text-muted">
                      {item.detail} · {item.status}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end">
                    <span
                      className={`text-[11px] font-semibold ${
                        item.priority === "high"
                          ? TONE.danger
                          : item.priority === "medium"
                            ? TONE.warning
                            : TONE.neutral
                      }`}
                    >
                      {dayLabel(item.daysLeft)}
                    </span>
                    <span className="text-[10px] text-text-muted">{shortDate(item.dueAt)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyLine>
            Nothing due in the next 30 days — assignments, fees, exams, library returns and gate passes all clear.
          </EmptyLine>
        )}
      </SectionCard>

      {/* ── 7. Money + extras (full mode only) ────────────────────── */}
      {!compact && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <SectionCard title="Fee breakdown" icon={Wallet}>
            {fees.byType.length > 0 ? (
              <div className="space-y-3">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs text-text-muted">Outstanding</span>
                  <span className={`text-lg font-semibold tabular-nums ${fees.totalDue > 0 ? TONE.danger : TONE.success}`}>
                    {inr(fees.totalDue)}
                  </span>
                </div>
                {fees.byType.map((row) => {
                  const pct = row.amount > 0 ? Math.min(100, (row.paid / row.amount) * 100) : 0;
                  return (
                    <div key={row.feeType}>
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-medium text-text-secondary">
                          {row.feeType.replace(/_/g, " ")}
                        </span>
                        <span className="tabular-nums text-text-muted">
                          {inr(row.paid)} / {inr(row.amount)}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-bg-elevated">
                        <div
                          className={`h-full rounded-full ${pct >= 100 ? "bg-emerald-500/80" : "bg-action-primary/70"}`}
                          style={{ width: `${Math.max(2, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
                <Link href="/student/fees" className="inline-block text-[11px] font-semibold text-action-primary hover:underline">
                  Open fees & dues →
                </Link>
              </div>
            ) : (
              <EmptyLine>No fee ledger entries for your account yet.</EmptyLine>
            )}
          </SectionCard>

          <SectionCard title="Next exam" icon={CalendarClock}>
            {exams.next ? (
              <div className="space-y-3">
                <div>
                  <p className="text-sm font-semibold text-text-primary">{exams.next.label}</p>
                  <p className="text-xs text-text-muted">{exams.next.subject ?? "Exam"}</p>
                </div>
                <div className="flex items-center gap-2 rounded-xl border border-border bg-bg-elevated px-3 py-2">
                  <Clock className="h-4 w-4 text-action-primary" />
                  <div>
                    <p className="text-xs font-semibold text-text-primary">
                      {shortDate(exams.next.date)}
                    </p>
                    <p className="text-[10px] text-text-muted">{dayLabel(daysUntil(exams.next.date))}</p>
                  </div>
                </div>
                {exams.upcoming.length > 1 && (
                  <ul className="space-y-1">
                    {exams.upcoming.slice(1, 4).map((exam) => (
                      <li key={`${exam.date}-${exam.label}`} className="flex items-center justify-between text-[11px]">
                        <span className="truncate text-text-secondary">{exam.subject ?? exam.label}</span>
                        <span className="shrink-0 text-text-muted">{shortDate(exam.date)}</span>
                      </li>
                    ))}
                  </ul>
                )}
                <Link href="/student/exams" className="inline-block text-[11px] font-semibold text-action-primary hover:underline">
                  Full exam schedule →
                </Link>
              </div>
            ) : (
              <EmptyLine>No exam dates published by the exam branch yet.</EmptyLine>
            )}
          </SectionCard>

          <SectionCard title="Library & achievements" icon={Library}>
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-xl border border-border bg-bg-elevated px-3 py-2">
                <div className="flex items-center gap-2">
                  <Library className="h-4 w-4 text-text-muted" />
                  <span className="text-xs font-medium text-text-secondary">Books issued</span>
                </div>
                <span className="text-sm font-semibold tabular-nums text-text-primary">
                  {library.active}
                  {library.overdue > 0 && (
                    <span className={`ml-1 text-[10px] font-semibold ${TONE.danger}`}>
                      {library.overdue} overdue
                    </span>
                  )}
                </span>
              </div>
              {library.items.slice(0, 3).map((item) => (
                <div key={item.id} className="flex items-center justify-between text-[11px]">
                  <span className="truncate text-text-secondary">{item.title}</span>
                  <span className={`shrink-0 ${item.status === "OVERDUE" ? TONE.danger : "text-text-muted"}`}>
                    {shortDate(item.dueAt)}
                  </span>
                </div>
              ))}

              <div className="flex items-center justify-between rounded-xl border border-border bg-bg-elevated px-3 py-2">
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-text-muted" />
                  <span className="text-xs font-medium text-text-secondary">Achievements</span>
                </div>
                <span className="text-sm font-semibold tabular-nums text-text-primary">
                  {achievements.count}
                </span>
              </div>
              {achievements.latest.slice(0, 2).map((item) => (
                <div key={item.code} className="flex items-center justify-between text-[11px]">
                  <span className="truncate text-text-secondary">{item.title}</span>
                  <span className="shrink-0 text-text-muted">{shortDate(item.earnedAt)}</span>
                </div>
              ))}
              {achievements.count === 0 && (
                <p className="text-[11px] text-text-muted">
                  Achievements appear when faculty or HODs award them for classes, events and service.
                </p>
              )}
            </div>
          </SectionCard>
        </div>
      )}

      {/* ── Footer note ───────────────────────────────────────────── */}
      <p className="flex items-center gap-1.5 pb-1 text-[10px] text-text-muted">
        <CheckCircle2 className="h-3 w-3 text-action-success" />
        Every figure above is computed from your own attendance, marks, fee, library and exam records.
        {" "}
        <Link href="/student/attendance" className="font-semibold text-action-primary hover:underline">
          Attendance
        </Link>
        {" · "}
        <Link href="/student/marks" className="font-semibold text-action-primary hover:underline">
          Marks
        </Link>
        {" · "}
        <Link href="/student/exams" className="font-semibold text-action-primary hover:underline">
          Exams
        </Link>
      </p>
    </div>
  );
}

// ── Timetable row ──────────────────────────────────────────────────────────

function TimetableRow({
  start,
  end,
  hall,
  title,
  subtitle,
  badge,
}: {
  start: string;
  end: string;
  hall: string;
  title: string;
  subtitle: string;
  badge: string;
}) {
  const now = new Date().toTimeString().slice(0, 5);
  const state = now >= end ? "done" : now >= start ? "live" : "upcoming";

  return (
    <div
      className={`flex flex-wrap items-center gap-3 rounded-xl border px-3 py-2 ${
        state === "live"
          ? "border-action-primary/40 bg-action-primary/5"
          : "border-border bg-bg-elevated"
      }`}
    >
      <span
        className={`inline-flex h-6 min-w-6 items-center justify-center rounded-md px-1.5 text-[10px] font-bold ${
          state === "live" ? "bg-action-primary text-white" : "bg-bg-surface text-text-muted"
        }`}
      >
        {badge}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-xs font-semibold text-text-primary">{title}</span>
        <span className="block truncate text-[11px] text-text-muted">
          {subtitle}
          {hall ? ` · ${hall}` : ""}
        </span>
      </span>
      <span className="shrink-0 text-[11px] font-semibold tabular-nums text-text-secondary">
        {start}–{end}
      </span>
      {state === "live" && (
        <span className="shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-700">
          now
        </span>
      )}
    </div>
  );
}

// ── Helpers ────────────────────────────────────────────────────────────────

function daysUntil(iso: string): number | null {
  const target = new Date(iso.length <= 10 ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(target.getTime())) return null;
  const today = new Date();
  const a = Date.UTC(target.getFullYear(), target.getMonth(), target.getDate());
  const b = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((a - b) / 86_400_000);
}

function exportDeadlines(items: InsightsPayload["data"]["deadlines"], roll: string | null) {
  const header = ["kind", "title", "detail", "status", "due_at", "days_left", "priority"];
  const escape = (value: unknown) => {
    const text = String(value ?? "");
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const lines = items.map((item) =>
    [
      item.kind,
      item.title,
      item.detail,
      item.status,
      item.dueAt,
      item.daysLeft ?? "",
      item.priority,
    ]
      .map(escape)
      .join(","),
  );
  const csv = [header.join(","), ...lines].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `deadlines-${roll ?? "student"}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export default AcademicCommandCentre;
