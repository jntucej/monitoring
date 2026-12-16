/**
 * shared/attendance/AttendanceSummaryCards.tsx — per-subject attendance
 * summary with delta + achievement cross-link. The "STATUS" step of the
 * attendance loop: "Physics: 87% · 3 absences · 1 unexcused". Also
 * surfaces the "90% attendance streak" achievement progress when active.
 */

"use client";

import { TrendingUp, TrendingDown, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";

export interface SubjectAttendance {
  subject: string;
  /** 0–1 attendance rate. */
  rate: number;
  absences: number;
  unexcused: number;
  /** Delta vs last period (percentage points, negative = worse). */
  delta: number;
}

export interface AttendanceSummaryCardsProps {
  subjects: SubjectAttendance[];
  /** The attendance achievement threshold (default 0.9 = 90%). */
  achievementThreshold?: number;
  /** Class name. */
  className?: string;
}

export function AttendanceSummaryCards({
  subjects,
  achievementThreshold = 0.9,
  className,
}: AttendanceSummaryCardsProps) {
  // Overall rate = average of subject rates.
  const overall =
    subjects.length > 0
      ? subjects.reduce((sum, s) => sum + s.rate, 0) / subjects.length
      : 0;
  const achieved = overall >= achievementThreshold;

  return (
    <div className={cn("min-w-0 space-y-3", className)}>
      {/* Overall + achievement */}
      <div className="surface-card flex min-w-0 flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium text-text-muted">Overall attendance</p>
          <p className="text-2xl font-bold tabular-nums text-text-primary">
            {(overall * 100).toFixed(0)}%
          </p>
        </div>
        <div
          className={cn(
            "flex min-w-0 items-center gap-2 rounded-lg border px-3 py-2",
            achieved
              ? "border-action-success/25 bg-action-success/10 text-action-success"
              : "border-border bg-bg-elevated text-text-muted",
          )}
        >
          <Trophy className="size-4 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs font-semibold">
              {achieved
                ? "Attendance streak achieved"
                : `${Math.max(0, Math.round((achievementThreshold - overall) * 100))}% to go for "Perfect Month"`}
            </p>
            <p className="text-[10px] opacity-80">
              {achieved
                ? `${Math.round(achievementThreshold * 100)}%+ this period`
                : `${(overall * 100).toFixed(0)}% / ${Math.round(achievementThreshold * 100)}%`}
            </p>
          </div>
        </div>
      </div>

      {/* Per-subject cards */}
      <div className="grid grid-cols-1 gap-2 min-[380px]:grid-cols-2 sm:grid-cols-3">
        {subjects.map((s) => {
          const deltaUp = s.delta > 0;
          const atRisk = s.rate < 0.75;
          return (
            <div key={s.subject} className="surface-card min-w-0 p-3">
              <p className="truncate text-xs font-semibold text-text-secondary">{s.subject}</p>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <span
                  className={cn(
                    "text-lg font-bold tabular-nums",
                    atRisk ? "text-action-danger" : "text-text-primary",
                  )}
                >
                  {(s.rate * 100).toFixed(0)}%
                </span>
                <span
                  className={cn(
                    "flex items-center gap-0.5 text-[10px] font-semibold tabular-nums",
                    deltaUp
                      ? "text-action-success"
                      : s.delta < 0
                        ? "text-action-danger"
                        : "text-text-muted",
                  )}
                >
                  {deltaUp ? (
                    <TrendingUp className="size-3" aria-hidden="true" />
                  ) : s.delta < 0 ? (
                    <TrendingDown className="size-3" aria-hidden="true" />
                  ) : null}
                  {deltaUp ? "+" : ""}
                  {s.delta.toFixed(0)}%
                </span>
              </div>
              <p className="mt-1 text-[10px] text-text-muted">
                {s.absences} absences · {s.unexcused} unexcused
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default AttendanceSummaryCards;
