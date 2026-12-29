"use client";

import { Activity, CalendarCheck, Flame } from "lucide-react";
import { computeAttendanceCushion as calculateAttendanceCushion } from "@/lib/attendance-schedule-math";
import { cn } from "@/lib/utils";
import { AnimatedNumber } from "./AnimatedNumber";
import { AttendanceTrendChart, WeekdayPatternChart } from "./ChartSlots";
import {
  DashSurface,
  EmptyLine,
  MetaRow,
  Pill,
  type Tone,
} from "./DashboardSurface";
import { toneForPct } from "./format";
import type { InsightsData } from "./types";

interface AttendancePanelProps {
  insights: InsightsData | null;
  threshold: number | null;
}

const TONE_STROKE: Record<Tone, string> = {
  ok: "text-action-success",
  warn: "text-action-warning",
  danger: "text-action-danger",
  info: "text-action-info",
  neutral: "text-action-primary",
};

function AttendanceGauge({ pct, tone }: { pct: number; tone: Tone }) {
  const size = 148;
  const stroke = 12;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = circumference * (1 - clamped / 100);
  return (
    <div
      className="relative"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Attendance ${clamped.toFixed(1)} percent`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={stroke}
          className="text-bg-elevated"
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
          stroke="currentColor"
          className={cn(
            "transition-[stroke-dashoffset] duration-1000 ease-out",
            TONE_STROKE[tone],
          )}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          className="text-3xl font-bold tracking-tight tabular-nums text-text-primary"
          aria-live="polite"
        >
          <AnimatedNumber value={clamped} decimals={1} suffix="%" />
        </span>
        <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-text-muted">
          overall
        </span>
      </div>
    </div>
  );
}

export function AttendancePanel({ insights, threshold }: AttendancePanelProps) {
  const attendance = insights?.attendance ?? null;
  const overall = attendance?.overall ?? null;
  const present = overall?.present ?? 0;
  const absent = overall?.absent ?? 0;
  const total = overall?.total ?? 0;
  const pct = insights?.academic.attendancePct ?? overall?.pct ?? null;
  const hasData = total > 0 || (attendance?.daily.length ?? 0) > 0;
  const target = threshold ?? 75;
  const tone: Tone = pct == null ? "neutral" : toneForPct(pct, target);
  const cushion =
    threshold != null && total > 0
      ? calculateAttendanceCushion(present, total, threshold)
      : null;
  const todayStatus = attendance?.todayStatus ?? "unmarked";
  const todayTone: Tone =
    todayStatus === "present"
      ? "ok"
      : todayStatus === "absent"
        ? "danger"
        : "neutral";
  const todayLabel =
    todayStatus === "present"
      ? "Present"
      : todayStatus === "absent"
        ? "Absent"
        : "Unmarked";

  return (
    <DashSurface
      title="Attendance runway"
      subtitle={
        total > 0
          ? `${present} present · ${absent} absent · ${total} sessions`
          : "Session-by-session attendance exposure"
      }
      icon={CalendarCheck}
      action={{ href: "/student/attendance", label: "Attendance register" }}
    >
      {!hasData || pct == null ? (
        <EmptyLine>
          No attendance sessions recorded yet. Once faculty post attendance,
          your runway, weekday pattern and streaks will appear here.
        </EmptyLine>
      ) : (
        <div className="space-y-5">
          <div className="grid gap-5 md:grid-cols-[164px_1fr]">
            <div className="flex flex-col items-center justify-center gap-2">
              <AttendanceGauge pct={pct} tone={tone} />
              <Pill tone={tone}>
                {tone === "ok"
                  ? threshold != null
                    ? `Above ${threshold}% gate`
                    : "On track"
                  : tone === "warn"
                    ? threshold != null
                      ? `Near ${threshold}% gate`
                      : "Needs attention"
                    : `Below ${threshold ?? 75}% gate`}
              </Pill>
            </div>

            <div className="flex min-w-0 flex-col gap-3">
              <div
                className={cn(
                  "rounded-xl border px-3.5 py-3 text-xs leading-relaxed",
                  cushion?.atRisk
                    ? "border-action-danger/25 bg-action-danger/5 text-text-secondary"
                    : "border-action-success/25 bg-action-success/5 text-text-secondary",
                )}
              >
                {cushion ? (
                  cushion.atRisk ? (
                    <>
                      <span className="font-semibold text-text-primary">
                        Attend the next {cushion.classesNeeded}{" "}
                        {cushion.classesNeeded === 1 ? "class" : "classes"}
                      </span>{" "}
                      to climb back above the {threshold}% eligibility gate.
                    </>
                  ) : (
                    <>
                      <span className="font-semibold text-text-primary">
                        {cushion.safeSkips} safe{" "}
                        {cushion.safeSkips === 1 ? "skip" : "skips"} available
                      </span>{" "}
                      before dropping below the {threshold}% eligibility gate.
                    </>
                  )
                ) : (
                  <>
                    Attendance gate is not configured in the catalog; showing
                    raw session totals without a policy cushion.
                  </>
                )}
              </div>

              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  {
                    label: "Present",
                    value: present,
                    tone: "text-action-success",
                  },
                  {
                    label: "Absent",
                    value: absent,
                    tone: "text-action-danger",
                  },
                  {
                    label: "Unmarked",
                    value: Math.max(0, total - present - absent),
                    tone: "text-text-secondary",
                  },
                ].map((cell) => (
                  <div
                    key={cell.label}
                    className="rounded-xl border border-border bg-bg-elevated/40 px-3 py-2"
                  >
                    <dt className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                      {cell.label}
                    </dt>
                    <dd
                      className={cn(
                        "mt-0.5 text-base font-bold tabular-nums",
                        cell.tone,
                      )}
                    >
                      {cell.value}
                    </dd>
                  </div>
                ))}
                <div className="rounded-xl border border-border bg-bg-elevated/40 px-3 py-2">
                  <dt className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                    Today
                  </dt>
                  <dd className="mt-0.5">
                    <Pill tone={todayTone}>{todayLabel}</Pill>
                  </dd>
                </div>
              </dl>

              <dl className="grid grid-cols-2 gap-x-4 rounded-xl border border-border bg-bg-elevated/30 px-3.5 py-2.5">
                <MetaRow
                  label="Current streak"
                  value={`${attendance?.streaks.current ?? 0} days`}
                />
                <MetaRow
                  label="Best streak"
                  value={`${attendance?.streaks.best ?? 0} days`}
                />
              </dl>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="min-w-0">
              <div className="mb-1.5 flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                  <Activity className="size-3.5" aria-hidden />
                  Monthly trend
                </h3>
                {threshold != null && (
                  <span className="text-[10px] text-text-muted">
                    dashed = {threshold}% gate
                  </span>
                )}
              </div>
              <AttendanceTrendChart
                monthly={attendance?.monthly ?? []}
                threshold={threshold}
              />
            </div>
            <div className="min-w-0">
              <h3 className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                <Flame className="size-3.5" aria-hidden />
                Weekday pattern
              </h3>
              <WeekdayPatternChart
                weekday={attendance?.weekday ?? []}
                threshold={threshold ?? 75}
              />
            </div>
          </div>
        </div>
      )}
    </DashSurface>
  );
}

export default AttendancePanel;
