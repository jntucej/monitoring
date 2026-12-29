"use client";

import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  MapPin,
  Ticket,
  UserCheck,
  XCircle,
} from "lucide-react";
import { AcademicDayStatus } from "@/components/shared/AcademicDayStatus";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { cn } from "@/lib/utils";
import { fmtClock, minsUntil } from "./format";
import type { DashboardData, HubData, InsightsData, NextClass } from "./types";
import type { ConfirmationState } from "@/app/api/student/class-confirmations/today/route";

interface TodayRailProps {
  insights: InsightsData | null;
  hub: HubData | null;
  dash: DashboardData | null;
  periods: NextClass[];
}

interface RailCellProps {
  href: string;
  icon: typeof MapPin;
  label: string;
  value: string;
  meta: string;
  tone: "ok" | "warn" | "danger" | "info" | "neutral";
}

const DOT_TONE: Record<RailCellProps["tone"], string> = {
  ok: "bg-action-success",
  warn: "bg-action-warning",
  danger: "bg-action-danger",
  info: "bg-action-info",
  neutral: "bg-text-muted",
};

function RailCell({
  href,
  icon: Icon,
  label,
  value,
  meta,
  tone,
}: RailCellProps) {
  return (
    <Link
      href={href}
      className="group flex min-w-0 items-start gap-3 rounded-xl border border-border bg-bg-surface p-3.5 transition-colors hover:border-action-primary/35 hover:bg-bg-elevated/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
    >
      <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-bg-elevated text-text-secondary">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span
            className={cn("size-1.5 rounded-full", DOT_TONE[tone])}
            aria-hidden
          />
          <p className="truncate text-[10px] font-semibold uppercase tracking-[0.14em] text-text-muted">
            {label}
          </p>
        </div>
        <p className="mt-1 truncate text-sm font-bold text-text-primary">
          {value}
        </p>
        <p className="mt-0.5 line-clamp-2 text-[11px] leading-snug text-text-muted">
          {meta}
        </p>
      </div>
      <ArrowRight
        className="mt-1 size-3.5 shrink-0 text-text-muted opacity-0 transition-opacity group-hover:opacity-100"
        aria-hidden
      />
    </Link>
  );
}

export function TodayRail({ insights, hub, dash, periods }: TodayRailProps) {
  const scan = dash?.lastScan ?? null;
  const presenceValue = scan
    ? scan.direction === "IN"
      ? "On campus"
      : "Off campus"
    : "Unknown";
  const presenceMeta = scan
    ? `Last ${scan.direction} at ${scan.locationName} · ${fmtClock(scan.timestamp)}`
    : "No recent gate scan";

  const todayStatus = insights?.attendance.todayStatus ?? "unmarked";
  const todayValue =
    todayStatus === "present"
      ? "Marked present"
      : todayStatus === "absent"
        ? "Marked absent"
        : "Not marked yet";
  const todayTone: RailCellProps["tone"] =
    todayStatus === "present"
      ? "ok"
      : todayStatus === "absent"
        ? "danger"
        : "neutral";
  const streaks = insights?.attendance.streaks;
  const todayMeta = streaks
    ? `Current streak ${streaks.current}d · Best ${streaks.best}d`
    : "No attendance streak yet";

  const livePeriods = periods.filter((p) => (minsUntil(p.end) ?? -1) >= 0);
  const next = livePeriods[0] ?? null;
  const nextMins = next ? minsUntil(next.start) : null;
  const nextValue = next
    ? (next.subject ?? `Period ${next.periodNo}`)
    : "No classes left today";
  const nextMeta = next
    ? `${next.start}–${next.end} · ${next.hall || "TBA"} · ${
        nextMins != null && nextMins <= 0
          ? "in progress"
          : nextMins != null
            ? `in ${nextMins} min`
            : "scheduled"
      }`
    : "Check the timetable for upcoming days";
  const nextTone: RailCellProps["tone"] = !next
    ? "neutral"
    : nextMins != null && nextMins <= 0
      ? "ok"
      : "info";

  const activePasses = dash?.activePasses ?? [];
  const approvedRecent = (hub?.recentPasses ?? []).filter((p) =>
    p.status.toUpperCase().startsWith("APPROVED"),
  );
  const passCount = activePasses.length || approvedRecent.length;
  const firstPass = activePasses[0];
  const leaveCount = dash?.attendance.activeLeave?.count ?? 0;
  const passValue =
    passCount > 0
      ? `${passCount} active pass${passCount > 1 ? "es" : ""}`
      : "No active passes";
  const passMeta = firstPass
    ? `${firstPass.reason} · until ${fmtClock(firstPass.to)}`
    : leaveCount > 0
      ? `${leaveCount} active leave request${leaveCount > 1 ? "s" : ""}`
      : "Apply from Gate Passes when you need to leave";

  return (
    <section aria-label="Right now" className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2">
          <h2 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-text-muted">
            Right now
          </h2>
          <WidgetBoundary name="academic-day-status">
            <AcademicDayStatus />
          </WidgetBoundary>
        </div>
        <Link
          href="/student/attendance"
          className="inline-flex items-center gap-1 text-[11px] font-medium text-text-secondary hover:text-action-primary"
        >
          Attendance register
          <ArrowRight className="size-3" aria-hidden />
        </Link>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <RailCell
          href="/student/history"
          icon={MapPin}
          label="Gate presence"
          value={presenceValue}
          meta={presenceMeta}
          tone={scan ? (scan.direction === "IN" ? "ok" : "warn") : "neutral"}
        />
        <RailCell
          href="/student/attendance"
          icon={UserCheck}
          label="Today's attendance"
          value={todayValue}
          meta={todayMeta}
          tone={todayTone}
        />
        <RailCell
          href="/student/today-class"
          icon={CalendarClock}
          label="Next class"
          value={nextValue}
          meta={nextMeta}
          tone={nextTone}
        />
        <RailCell
          href="/student/passes"
          icon={Ticket}
          label="Passes & leave"
          value={passValue}
          meta={passMeta}
          tone={passCount > 0 || leaveCount > 0 ? "info" : "neutral"}
        />
      </div>
    </section>
  );
}

export function TimetablePanel({
  periods,
  flexible,
  confirmations,
}: {
  periods: NextClass[];
  flexible: Array<{ type: string; start: string; end: string; hall: string }>;
  /** Optional per-period faculty confirmation state (from
   *  /api/student/class-confirmations/today). Keyed by period number. */
  confirmations?: Record<
    number,
    { state: ConfirmationState; faculty: string | null }
  >;
}) {
  const hasAny = periods.length > 0 || flexible.length > 0;
  const stateFor = (p: NextClass) => confirmations?.[p.periodNo] ?? null;
  const CONF_LABEL: Record<ConfirmationState, string> = {
    CONFIRMED: "Confirmed",
    CANCELLED: "Cancelled",
    SUBSTITUTE_REQ: "Substitute",
    PENDING: "Awaiting confirmation",
  };
  const CONF_TONE: Record<ConfirmationState, string> = {
    CONFIRMED: "bg-action-success/10 text-action-success",
    CANCELLED: "bg-action-danger/10 text-action-danger",
    SUBSTITUTE_REQ: "bg-action-warning/10 text-action-warning",
    PENDING: "bg-bg-elevated text-text-muted",
  };
  return (
    <div className="space-y-3">
      {!hasAny ? (
        <div className="rounded-xl border border-dashed border-border bg-bg-elevated/50 px-3 py-6 text-center text-xs text-text-muted">
          No classes or flexible sessions scheduled today.{" "}
          <Link
            href="/student/timetable"
            className="font-semibold text-action-primary hover:underline"
          >
            Open weekly timetable
          </Link>
        </div>
      ) : (
        <>
          {periods.length > 0 && (
            <ol className="space-y-2">
              {periods.slice(0, 6).map((period) => {
                const isPast = (minsUntil(period.end) ?? 0) < 0;
                const startMins = minsUntil(period.start);
                const isLive = startMins != null && startMins <= 0 && !isPast;
                const mins = startMins ?? 0;
                return (
                  <li
                    key={`${period.periodNo}-${period.start}`}
                    className={cn(
                      "flex items-center gap-3 rounded-xl border border-border bg-bg-surface p-2.5",
                      isPast && "opacity-55",
                      isLive && "border-action-success/40 bg-action-success/5",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-8 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold",
                        isLive
                          ? "bg-action-success/15 text-action-success"
                          : "bg-bg-elevated text-text-secondary",
                      )}
                    >
                      P{period.periodNo}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-text-primary">
                        {period.subject ?? "Class period"}
                      </p>
                      <p className="truncate text-[11px] text-text-muted">
                        {period.start}–{period.end} · {period.hall || "TBA"}
                        {period.faculty ? ` · ${period.faculty}` : ""}
                      </p>
                    </div>
                    {(() => {
                      const conf = stateFor(period);
                      const cancelled = conf?.state === "CANCELLED";
                      return (
                        <>
                          {conf && (
                            <span
                              className={cn(
                                "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                                CONF_TONE[conf.state],
                              )}
                            >
                              {CONF_LABEL[conf.state]}
                            </span>
                          )}
                          {isLive && !cancelled ? (
                            <span className="shrink-0 rounded-full bg-action-success/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-action-success">
                              Live now
                            </span>
                          ) : !cancelled && !isPast && mins > 0 ? (
                            <span className="shrink-0 rounded-full bg-action-info/10 px-2 py-0.5 text-[10px] font-semibold text-action-info">
                              in {mins}m
                            </span>
                          ) : null}
                        </>
                      );
                    })()}
                  </li>
                );
              })}
            </ol>
          )}
          {flexible.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-text-muted">
                Flexible sessions today
              </p>
              <ul className="space-y-1.5">
                {flexible.slice(0, 4).map((slot, index) => (
                  <li
                    key={`${slot.start}-${index}`}
                    className="flex items-center gap-2 rounded-lg border border-action-warning/30 bg-action-warning/10 px-2.5 py-1.5 text-xs"
                  >
                    <CalendarDays
                      className="size-3.5 shrink-0 text-action-warning"
                      aria-hidden
                    />
                    <span className="truncate font-semibold text-text-primary">
                      {slot.type || "Flexible"}
                    </span>
                    <span className="ml-auto shrink-0 text-text-muted">
                      {slot.start}–{slot.end} · {slot.hall || "TBA"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
