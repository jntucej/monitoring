"use client";

import { useMemo } from "react";
import { CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import { EmptyLine, MiniProgress, Pill, TONE_TEXT } from "./DashboardSurface";
import type {
  AttendanceHeatmapData,
  HeatmapDay,
  HeatmapMonth,
  HeatmapSubject,
  HeatmapWeekday,
} from "./heatmap-types";
import {
  WEEK_HEADERS,
  addDays,
  formatDayLabel,
  formatMonth,
  formatPct,
  formatWeekRange,
  handleGridKeyDown,
  heatCellClass,
  heatSoftClass,
  parseIso,
  startOfWeekIso,
  statusLabel,
  toneFor,
} from "./heatmap-utils";

function HeatLegend({ threshold }: { threshold: number }) {
  return (
    <div className="flex flex-wrap items-center gap-2.5 text-[10px] text-text-muted">
      <span className="inline-flex items-center gap-1">
        <span className="size-2.5 rounded-[3px] border border-border/70 bg-bg-elevated/60" />
        no session
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="size-2.5 rounded-[3px] bg-action-danger/75" />
        &lt;50%
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="size-2.5 rounded-[3px] bg-action-warning/75" />
        50–74%
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="size-2.5 rounded-[3px] bg-action-success/70" />
        75–89%
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="size-2.5 rounded-[3px] bg-action-success" />
        90%+
      </span>
      <span className="text-text-muted/80">gate {threshold}%</span>
    </div>
  );
}

export function WeeklyHeatmap({
  data,
  threshold,
  selected,
  onSelect,
}: {
  data: AttendanceHeatmapData;
  threshold: number;
  selected: string | null;
  onSelect: (date: string) => void;
}) {
  const byDate = useMemo(
    () => new Map(data.daily.map((d) => [d.date, d])),
    [data.daily],
  );
  const thisWeek = startOfWeekIso(data.range.to);
  const recentWeeks = useMemo(
    () => [...data.weekly].slice(-8).reverse(),
    [data.weekly],
  );

  if (recentWeeks.length === 0) {
    return <EmptyLine>No weekly attendance recorded yet.</EmptyLine>;
  }

  return (
    <div className="overflow-x-auto pb-1">
      <div
        className="min-w-[620px] space-y-1.5"
        onKeyDown={(event) =>
          handleGridKeyDown(
            event,
            data.range,
            selected ?? data.range.to,
            onSelect,
          )
        }
      >
        <div className="grid grid-cols-[104px_repeat(7,minmax(0,1fr))_128px] items-center gap-1.5 px-1">
          <span className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
            Week
          </span>
          {WEEK_HEADERS.map((day) => (
            <span
              key={day}
              className="text-center text-[10px] font-semibold uppercase tracking-wide text-text-muted"
            >
              {day}
            </span>
          ))}
          <span className="text-right text-[10px] font-semibold uppercase tracking-wide text-text-muted">
            Attendance
          </span>
        </div>

        {recentWeeks.map((week) => {
          const isCurrent = week.weekStart === thisWeek;
          const tone = toneFor(week.pct, threshold);
          return (
            <div
              key={week.weekStart}
              className="grid grid-cols-[104px_repeat(7,minmax(0,1fr))_128px] items-center gap-1.5 rounded-lg px-1 py-0.5"
            >
              <span className="truncate text-[11px] font-medium text-text-secondary">
                {isCurrent
                  ? "This week"
                  : formatWeekRange(week.weekStart, week.weekEnd)}
              </span>
              {Array.from({ length: 7 }, (_, i) => {
                const date = addDays(week.weekStart, i);
                const day = byDate.get(date) ?? null;
                const future = date > data.range.to;
                const isSelected = selected === date;
                return (
                  <button
                    key={date}
                    type="button"
                    data-date={date}
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => !future && onSelect(date)}
                    disabled={future}
                    aria-label={`${formatDayLabel(date)} — ${
                      future
                        ? "future"
                        : day
                          ? `${statusLabel(day.status)}, ${formatPct(day.pct)}, ${day.present} present of ${day.total} sessions`
                          : "no session"
                    }`}
                    aria-pressed={isSelected}
                    title={
                      future
                        ? `${formatDayLabel(date)} · future`
                        : day
                          ? `${formatDayLabel(date)} · ${statusLabel(day.status)} · ${formatPct(day.pct)} · ${day.present}/${day.total} sessions`
                          : `${formatDayLabel(date)} · no session`
                    }
                    className={cn(
                      "flex h-9 w-full items-center justify-center rounded-md text-[9px] font-semibold tabular-nums transition-[transform,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                      future
                        ? "cursor-default border border-dashed border-border/60 bg-bg-elevated/20 text-text-muted/40"
                        : heatCellClass(day?.pct ?? null, day?.total ?? 0),
                      isSelected &&
                        "ring-2 ring-focus-ring ring-offset-1 ring-offset-bg-surface",
                    )}
                  >
                    {parseIso(date).getUTCDate()}
                  </button>
                );
              })}
              <div className="flex flex-col items-end gap-1">
                <div className="flex items-center gap-1.5">
                  <Pill tone={tone}>{formatPct(week.pct)}</Pill>
                  <span className="text-[10px] tabular-nums text-text-muted">
                    {week.total > 0
                      ? `${week.present}/${week.total}`
                      : "no sessions"}
                  </span>
                </div>
                <MiniProgress
                  pct={week.pct ?? 0}
                  tone={tone}
                  className="w-full max-w-[112px]"
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SelectedDayDetail({
  date,
  day,
  threshold,
}: {
  date: string | null;
  day: HeatmapDay | null;
  threshold: number;
}) {
  if (!date) {
    return (
      <EmptyLine>
        Pick any day cell above to inspect how many sessions you attended that
        day.
      </EmptyLine>
    );
  }

  const tone = day ? toneFor(day.pct, threshold) : "neutral";
  return (
    <div className="rounded-xl border border-border bg-bg-elevated/30 px-3.5 py-3">
      <div className="flex flex-wrap items-center gap-2">
        <CalendarDays className="size-4 text-action-primary" aria-hidden />
        <span className="text-xs font-semibold text-text-primary">
          {formatDayLabel(date)}
        </span>
        <Pill tone={tone}>{day ? statusLabel(day.status) : "No record"}</Pill>
        <span className="ml-auto text-xs font-semibold tabular-nums text-text-secondary">
          {day
            ? `${formatPct(day.pct)} · ${day.present}/${day.total} sessions`
            : "No session recorded"}
        </span>
      </div>
      {day ? (
        <dl className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            {
              label: "Present",
              value: day.present,
              tone: "text-action-success",
            },
            { label: "Absent", value: day.absent, tone: "text-action-danger" },
            { label: "Late", value: day.late, tone: "text-action-warning" },
            {
              label: "Other",
              value: day.unmarked,
              tone: "text-text-secondary",
            },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-border bg-bg-surface px-2.5 py-1.5"
            >
              <dt className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
                {item.label}
              </dt>
              <dd className={cn("text-sm font-bold tabular-nums", item.tone)}>
                {item.value}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-2 text-[11px] text-text-muted">
          No attendance was recorded for this day, so it is not counted as
          present or absent.
        </p>
      )}
    </div>
  );
}

export function DailyHeatmap({
  data,
  threshold,
  selected,
  onSelect,
}: {
  data: AttendanceHeatmapData;
  threshold: number;
  selected: string | null;
  onSelect: (date: string) => void;
}) {
  const columns = useMemo(() => {
    const byDate = new Map(data.daily.map((d) => [d.date, d]));
    const end = data.range.to;
    const start = startOfWeekIso(data.range.from);
    const cols: Array<{
      start: string;
      days: Array<{ date: string; day: HeatmapDay | null; future: boolean }>;
    }> = [];
    for (let cursor = start; cursor <= end; cursor = addDays(cursor, 7)) {
      const days = Array.from({ length: 7 }, (_, i) => {
        const date = addDays(cursor, i);
        return { date, day: byDate.get(date) ?? null, future: date > end };
      });
      cols.push({ start: cursor, days });
    }
    return cols;
  }, [data.daily, data.range.from, data.range.to]);

  if (columns.length === 0) {
    return <EmptyLine>No daily attendance recorded yet.</EmptyLine>;
  }

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto pb-1">
        <div
          className="inline-flex gap-1"
          onKeyDown={(event) =>
            handleGridKeyDown(
              event,
              data.range,
              selected ?? data.range.to,
              onSelect,
            )
          }
        >
          <div className="flex flex-col gap-1">
            <div className="h-3" />
            {["Mon", "", "Wed", "", "Fri", "", "Sun"].map((label, i) => (
              <div
                key={`${label}-${i}`}
                className="flex h-3.5 items-center text-[8px] font-semibold uppercase tracking-wide text-text-muted"
              >
                {label}
              </div>
            ))}
          </div>
          {columns.map((column, index) => {
            const month = column.start.slice(0, 7);
            const previousMonth =
              index > 0 ? columns[index - 1].start.slice(0, 7) : null;
            return (
              <div key={column.start} className="flex flex-col gap-1">
                <div className="h-3 text-[8px] font-semibold uppercase tracking-wide text-text-muted">
                  {month !== previousMonth ? formatMonth(month) : ""}
                </div>
                {column.days.map(({ date, day, future }) => {
                  const isSelected = selected === date;
                  return (
                    <button
                      key={date}
                      type="button"
                      data-date={date}
                      tabIndex={isSelected ? 0 : -1}
                      onClick={() => !future && onSelect(date)}
                      disabled={future}
                      aria-label={`${formatDayLabel(date)} — ${
                        future
                          ? "future"
                          : day
                            ? `${statusLabel(day.status)}, ${formatPct(day.pct)}, ${day.present} present of ${day.total} sessions`
                            : "no session"
                      }`}
                      aria-pressed={isSelected}
                      title={
                        future
                          ? `${formatDayLabel(date)} · future`
                          : day
                            ? `${formatDayLabel(date)} · ${statusLabel(day.status)} · ${formatPct(day.pct)} · ${day.present}/${day.total} sessions`
                            : `${formatDayLabel(date)} · no session`
                      }
                      className={cn(
                        "size-3.5 rounded-[3px] transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                        future
                          ? "cursor-default border border-dashed border-border/50 bg-bg-elevated/20 opacity-40"
                          : heatCellClass(day?.pct ?? null, day?.total ?? 0),
                        isSelected &&
                          "ring-2 ring-focus-ring ring-offset-1 ring-offset-bg-surface",
                      )}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      <HeatLegend threshold={threshold} />
    </div>
  );
}

export function WeekdayHeatmap({
  weekday,
  threshold,
}: {
  weekday: HeatmapWeekday[];
  threshold: number;
}) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
      {weekday.map((day) => {
        const tone = toneFor(day.pct, threshold);
        return (
          <div
            key={day.dow}
            className={cn(
              "rounded-xl border p-2.5 text-center",
              heatSoftClass(day.pct, day.total),
            )}
          >
            <p className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
              {day.label}
            </p>
            <p
              className={cn(
                "mt-0.5 text-lg font-bold tabular-nums",
                TONE_TEXT[tone],
              )}
            >
              {formatPct(day.pct)}
            </p>
            <p className="text-[10px] tabular-nums text-text-muted">
              {day.total > 0 ? `${day.present}/${day.total}` : "no sessions"}
            </p>
            <MiniProgress pct={day.pct ?? 0} tone={tone} className="mt-1.5" />
          </div>
        );
      })}
    </div>
  );
}

export function MonthlyHeatmap({
  monthly,
  threshold,
}: {
  monthly: HeatmapMonth[];
  threshold: number;
}) {
  const recent = monthly.slice(-6);
  if (recent.length === 0) {
    return <EmptyLine>No monthly attendance recorded yet.</EmptyLine>;
  }
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
      {recent.map((month) => {
        const tone = toneFor(month.pct, threshold);
        return (
          <div
            key={month.month}
            className={cn(
              "rounded-xl border p-2.5",
              heatSoftClass(month.pct, month.total),
            )}
          >
            <p className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
              {formatMonth(month.month)}
            </p>
            <p
              className={cn(
                "mt-0.5 text-lg font-bold tabular-nums",
                TONE_TEXT[tone],
              )}
            >
              {formatPct(month.pct)}
            </p>
            <p className="text-[10px] tabular-nums text-text-muted">
              {month.total > 0
                ? `${month.present}/${month.total}`
                : "no sessions"}
            </p>
          </div>
        );
      })}
    </div>
  );
}

export function SubjectHeatmap({
  subjects,
  threshold,
}: {
  subjects: HeatmapSubject[];
  threshold: number;
}) {
  const sorted = useMemo(
    () =>
      [...subjects].sort((a, b) => {
        if (a.subjectCode === "UNMAPPED") return 1;
        if (b.subjectCode === "UNMAPPED") return -1;
        const aPct = a.pct ?? 101;
        const bPct = b.pct ?? 101;
        if (aPct !== bPct) return aPct - bPct;
        return b.total - a.total;
      }),
    [subjects],
  );

  if (sorted.length === 0) {
    return (
      <EmptyLine>
        No subject-mapped attendance yet. Once faculty record attendance against
        a subject, each subject&apos;s heat tile appears here.
      </EmptyLine>
    );
  }

  return (
    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {sorted.map((subject) => {
        const tone = toneFor(subject.pct, threshold);
        const isUnmapped = subject.subjectCode === "UNMAPPED";
        const atRisk =
          !isUnmapped && subject.pct != null && subject.pct < threshold;
        return (
          <div
            key={subject.subjectCode}
            className={cn(
              "rounded-xl border p-3",
              heatSoftClass(subject.pct, subject.total),
            )}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-mono text-xs font-bold text-text-primary">
                  {isUnmapped ? "Unmapped sessions" : subject.subjectCode}
                </p>
                <p className="mt-0.5 line-clamp-1 text-[11px] text-text-muted">
                  {subject.title ??
                    (isUnmapped
                      ? "Attendance rows without a subject code"
                      : "Subject title unavailable")}
                </p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <Pill tone={tone}>{formatPct(subject.pct)}</Pill>
                {atRisk && (
                  <span className="text-[9px] font-semibold uppercase tracking-wide text-action-danger">
                    below gate
                  </span>
                )}
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between text-[10px] tabular-nums text-text-muted">
              <span>
                {subject.present}/{subject.total} present
              </span>
              <span>{subject.absent} absent</span>
            </div>
            <MiniProgress
              pct={subject.pct ?? 0}
              tone={tone}
              className="mt-1.5"
            />
            {subject.avgTimeMinutes > 0 && (
              <p className="mt-1.5 text-[10px] text-text-muted">
                Avg {subject.avgTimeMinutes} min per session
                {subject.late > 0 ? ` · ${subject.late} late` : ""}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
