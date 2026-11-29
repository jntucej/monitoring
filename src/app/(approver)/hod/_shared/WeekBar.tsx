"use client";

/** Persona wrapper: HOD retention store -> shared SessionWeekBar. */
import { Flame, GraduationCap } from "lucide-react";
import { useHodRetention } from "@/stores/hodRetentionStore";
import { SessionWeekBar } from "@/components/shared/SessionWeekBar";

export function WeekBar() {
  const sessionDecisions = useHodRetention((s) => s.sessionDecisions);
  const todayWinsCount = useHodRetention((s) => s.todayWins.length);
  const teachingStreak = useHodRetention((s) => s.teachingStreak);
  const facultyStreak = useHodRetention((s) => s.facultyStreak);

  const streaks = [
    ...(teachingStreak > 0
      ? [{ icon: GraduationCap, value: teachingStreak, label: "Class marking streak", tone: "info" as const }]
      : []),
    ...(facultyStreak > 0
      ? [{ icon: Flame, value: facultyStreak, label: "Zero-escalation faculty streak", tone: "warn" as const }]
      : []),
  ];

  return (
    <SessionWeekBar
      sessionDecisions={sessionDecisions}
      todayWins={todayWinsCount}
      streaks={streaks}
    />
  );
}
