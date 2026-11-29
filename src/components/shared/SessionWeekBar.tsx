"use client";

import { LucideIcon } from "lucide-react";

/**
 * SessionWeekBar — persona-agnostic session-decisions strip for approver
 * consoles. Replaces the three duplicated `WeekBar` files in
 * principal/_shared, vice-principal/_shared and hod/_shared (each wired to a
 * different retention store). Pass the store values + optional streak badge.
 */
export interface SessionWeekBarProps {
  sessionDecisions: number;
  todayWins: number;
  /** Optional right-side streak chips. */
  streaks?: { icon: LucideIcon; value: number; label: string; tone?: "info" | "warn" }[];
  /** Compact badge (e.g. StreakBadge) rendered on the right; wins over `streaks`. */
  badge?: React.ReactNode;
}

export function SessionWeekBar({
  sessionDecisions,
  todayWins,
  streaks,
  badge,
}: SessionWeekBarProps) {
  return (
    <div className="surface-card mb-4 flex flex-wrap items-center justify-between gap-2 bg-bg-elevated/50 px-3 py-2 text-xs">
      <span className="text-text-muted">
        <span className="font-semibold text-text-primary">{sessionDecisions}</span> decisions
        this session
        {todayWins > 0 && (
          <>
            {" · "}
            <span className="font-semibold text-text-primary">{todayWins}</span> today
          </>
        )}
      </span>
      {badge ??
        (streaks?.length ? (
          <div className="flex items-center gap-2">
            {streaks.map((s) => (
              <div
                key={s.label}
                className={`flex items-center gap-1 rounded-full px-2 py-0.5 text-xs ${
                  s.tone === "warn"
                    ? "bg-action-warning/10 text-action-warning"
                    : "bg-action-info/10 text-action-info"
                }`}
                title={s.label}
              >
                <s.icon className="size-3" aria-hidden />
                <span className="font-semibold tabular-nums">{s.value}</span>
              </div>
            ))}
          </div>
        ) : null)}
    </div>
  );
}

export default SessionWeekBar;
