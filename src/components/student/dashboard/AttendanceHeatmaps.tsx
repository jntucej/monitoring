"use client";

import { useMemo, useState } from "react";
import {
  Activity,
  Award,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  CircleAlert,
  Flame,
  LayoutGrid,
  RefreshCw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DashSurface,
  EmptyLine,
  TONE_TEXT,
  type Tone,
} from "./DashboardSurface";
import {
  DailyHeatmap,
  MonthlyHeatmap,
  SelectedDayDetail,
  SubjectHeatmap,
  WeeklyHeatmap,
  WeekdayHeatmap,
} from "./AttendanceHeatmapGrids";
import { formatPct, toneFor } from "./heatmap-utils";
import type { AttendanceHeatmapData } from "./heatmap-types";

export type {
  AttendanceHeatmapData,
  HeatmapDay,
  HeatmapDayStatus,
  HeatmapMonth,
  HeatmapSubject,
  HeatmapWeek,
  HeatmapWeekday,
} from "./heatmap-types";

interface AttendanceHeatmapsProps {
  data: AttendanceHeatmapData | null;
  loading: boolean;
  error: string | null;
  threshold: number | null;
  weeks: number;
  onWeeksChange: (weeks: number) => void;
  onRefresh: () => void;
}

function SummaryTile({
  label,
  value,
  sub,
  tone,
  icon: Icon,
}: {
  label: string;
  value: string;
  sub: string;
  tone: Tone;
  icon: typeof Activity;
}) {
  return (
    <div className="rounded-xl border border-border bg-bg-elevated/30 p-3">
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-text-muted">
        <Icon className="size-3.5" aria-hidden />
        {label}
      </div>
      <p className={cn("mt-1 text-xl font-bold tabular-nums", TONE_TEXT[tone])}>
        {value}
      </p>
      <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-text-muted">
        {sub}
      </p>
    </div>
  );
}

export function AttendanceHeatmaps({
  data,
  loading,
  error,
  threshold,
  weeks,
  onWeeksChange,
  onRefresh,
}: AttendanceHeatmapsProps) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const target = threshold ?? 75;

  const selected = useMemo(() => {
    if (!data) return null;
    if (
      selectedDate &&
      selectedDate >= data.range.from &&
      selectedDate <= data.range.to
    ) {
      return selectedDate;
    }
    return data.range.to;
  }, [data, selectedDate]);

  const selectedDay = useMemo(
    () => data?.daily.find((day) => day.date === selected) ?? null,
    [data, selected],
  );

  const bestWeekday = useMemo(() => {
    if (!data) return null;
    return (
      [...data.weekday]
        .filter((day) => day.total > 0)
        .sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0))[0] ?? null
    );
  }, [data]);

  const riskSubjects = useMemo(() => {
    if (!data) return 0;
    return data.subjects.filter(
      (subject) =>
        subject.subjectCode !== "UNMAPPED" &&
        subject.pct != null &&
        subject.pct < target,
    ).length;
  }, [data, target]);

  return (
    <DashSurface
      title="Attendance heatmaps"
      subtitle="Weekly and daily attendance intensity from your own session records"
      icon={Flame}
      action={{ href: "/student/attendance", label: "Attendance register" }}
    >
      {error && (
        <div
          role="alert"
          className="mb-3 flex items-start gap-2 rounded-xl border border-action-danger/30 bg-action-danger/10 px-3 py-2.5 text-xs font-medium text-action-danger"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>Could not load attendance heatmaps: {error}</span>
        </div>
      )}

      {loading && !data ? (
        <div
          className="animate-pulse space-y-3"
          aria-label="Loading attendance heatmaps"
        >
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-20 rounded-xl bg-bg-elevated" />
            ))}
          </div>
          <div className="h-40 rounded-xl bg-bg-elevated" />
          <div className="h-24 rounded-xl bg-bg-elevated" />
        </div>
      ) : !data ? (
        <EmptyLine>
          No attendance heatmap data is available yet. Once faculty record
          attendance, your weekly, daily and subject intensity maps will appear
          here.
        </EmptyLine>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <SummaryTile
              label={`Last ${data.range.weeks} weeks`}
              value={formatPct(data.overall.pct)}
              sub={`${data.overall.present}/${data.overall.total} sessions attended`}
              tone={toneFor(data.overall.pct, target)}
              icon={CalendarCheck}
            />
            <SummaryTile
              label="Current streak"
              value={`${data.streaks.current} ${data.streaks.current === 1 ? "day" : "days"}`}
              sub={`Best streak ${data.streaks.best} ${data.streaks.best === 1 ? "day" : "days"}`}
              tone={data.streaks.current > 0 ? "ok" : "neutral"}
              icon={Award}
            />
            <SummaryTile
              label="Best weekday"
              value={bestWeekday ? bestWeekday.label : "—"}
              sub={
                bestWeekday
                  ? `${formatPct(bestWeekday.pct)} · ${bestWeekday.present}/${bestWeekday.total} sessions`
                  : "No weekday data yet"
              }
              tone={bestWeekday ? toneFor(bestWeekday.pct, target) : "neutral"}
              icon={Activity}
            />
            <SummaryTile
              label="Subjects at risk"
              value={String(riskSubjects)}
              sub={
                riskSubjects > 0
                  ? `Below the ${target}% attendance gate`
                  : `All mapped subjects are at or above ${target}%`
              }
              tone={riskSubjects > 0 ? "warn" : "ok"}
              icon={BookOpen}
            />
          </div>

          <section aria-labelledby="weekly-attendance-heading">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3
                  id="weekly-attendance-heading"
                  className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted"
                >
                  <CalendarCheck className="size-3.5" aria-hidden />
                  Weekly attendance
                </h3>
                <p className="mt-0.5 text-[11px] text-text-muted">
                  Each row is a week. The right column shows how many sessions
                  you attended out of how many were held.
                </p>
              </div>
              <button
                type="button"
                onClick={onRefresh}
                disabled={loading}
                className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-border bg-bg-elevated px-2.5 py-1 text-[11px] font-semibold text-text-secondary transition-colors hover:text-text-primary disabled:opacity-50"
              >
                <RefreshCw
                  className={cn("size-3.5", loading && "animate-spin")}
                  aria-hidden
                />
                Refresh
              </button>
            </div>
            <WeeklyHeatmap
              data={data}
              threshold={target}
              selected={selected}
              onSelect={setSelectedDate}
            />
            <div className="mt-2">
              <SelectedDayDetail
                date={selected}
                day={selectedDay}
                threshold={target}
              />
            </div>
          </section>

          <section aria-labelledby="daily-attendance-heading">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3
                  id="daily-attendance-heading"
                  className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted"
                >
                  <LayoutGrid className="size-3.5" aria-hidden />
                  Daily attendance heatmap
                </h3>
                <p className="mt-0.5 text-[11px] text-text-muted">
                  One square per day. Darker green means a higher share of the
                  day&apos;s sessions were attended.
                </p>
              </div>
              <div
                className="inline-flex rounded-lg border border-border bg-bg-elevated p-0.5"
                role="group"
                aria-label="Daily heatmap window"
              >
                {[12, 26, 52].map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => onWeeksChange(option)}
                    aria-pressed={weeks === option}
                    className={cn(
                      "min-h-7 rounded-md px-2.5 text-[10px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                      weeks === option
                        ? "bg-action-primary text-white"
                        : "text-text-muted hover:text-text-primary",
                    )}
                  >
                    {option}w
                  </button>
                ))}
              </div>
            </div>
            <DailyHeatmap
              data={data}
              threshold={target}
              selected={selected}
              onSelect={setSelectedDate}
            />
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <section aria-labelledby="weekday-attendance-heading">
              <h3
                id="weekday-attendance-heading"
                className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted"
              >
                <Activity className="size-3.5" aria-hidden />
                Weekday pattern
              </h3>
              <WeekdayHeatmap weekday={data.weekday} threshold={target} />
            </section>
            <section aria-labelledby="monthly-attendance-heading">
              <h3
                id="monthly-attendance-heading"
                className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted"
              >
                <CalendarDays className="size-3.5" aria-hidden />
                Monthly intensity
              </h3>
              <MonthlyHeatmap monthly={data.monthly} threshold={target} />
            </section>
          </div>

          <section aria-labelledby="subject-attendance-heading">
            <h3
              id="subject-attendance-heading"
              className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted"
            >
              <BookOpen className="size-3.5" aria-hidden />
              Subject attendance heatmap
            </h3>
            <SubjectHeatmap subjects={data.subjects} threshold={target} />
          </section>
        </div>
      )}
    </DashSurface>
  );
}

export default AttendanceHeatmaps;
