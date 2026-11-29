"use client";

/** Persona wrapper: principal retention store -> shared SessionWeekBar. */
import { usePrincipalRetention } from "@/stores/principalRetentionStore";
import { StreakBadge } from "../_retention/StreakBadge";
import { SessionWeekBar } from "@/components/shared/SessionWeekBar";

export function WeekBar() {
  const session = usePrincipalRetention((s) => s.sessionDecisions);
  const today = usePrincipalRetention((s) => s.todayWins.length);
  return (
    <SessionWeekBar
      sessionDecisions={session}
      todayWins={today}
      badge={<StreakBadge compact />}
    />
  );
}
