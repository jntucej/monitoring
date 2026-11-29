"use client";

/** Persona wrapper: VP retention store -> shared SessionWeekBar. */
import { useVPRetention } from "@/stores/vpRetentionStore";
import { StreakBadge } from "../_retention/StreakBadge";
import { SessionWeekBar } from "@/components/shared/SessionWeekBar";

export function WeekBar() {
  const session = useVPRetention((s) => s.sessionDecisions);
  const today = useVPRetention((s) => s.todayWins.length);
  return (
    <SessionWeekBar
      sessionDecisions={session}
      todayWins={today}
      badge={<StreakBadge compact />}
    />
  );
}
