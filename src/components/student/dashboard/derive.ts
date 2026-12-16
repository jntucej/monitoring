import type { InsightsData, NextClass } from "./types";

export interface FlexibleSlot {
  type: string;
  start: string;
  end: string;
  hall: string;
}

export interface OverviewSlice {
  nextClasses?: NextClass[];
  flexibleToday?: Array<{ type?: string; start: string; end: string; hall: string }>;
}

/**
 * Merge the rich insights timetable with the live attendance-overview payload.
 * The overview reflects scheduling changes made today, so it wins when present;
 * insights fills the gaps when the overview is empty or failed.
 */
export function deriveTimetable(
  insights: InsightsData | null,
  overview: OverviewSlice | null,
): { periods: NextClass[]; flexible: FlexibleSlot[] } {
  const overviewPeriods = overview?.nextClasses ?? [];
  const insightPeriods: NextClass[] = (
    insights?.attendance.timetable.periods ?? []
  ).map((p) => ({
    periodNo: p.period_no,
    start: p.start,
    end: p.end,
    hall: p.hall,
    faculty: p.faculty,
    subject: p.subject,
  }));
  const periods = [...(overviewPeriods.length > 0 ? overviewPeriods : insightPeriods)].sort(
    (a, b) => a.start.localeCompare(b.start),
  );

  const overviewFlex = overview?.flexibleToday ?? [];
  const insightFlex = insights?.attendance.timetable.flexibleToday ?? [];
  const flexible: FlexibleSlot[] = (
    overviewFlex.length > 0
      ? overviewFlex.map((f) => ({
          type: f.type ?? "Flexible",
          start: f.start,
          end: f.end,
          hall: f.hall,
        }))
      : insightFlex.map((f) => ({
          type: f.type,
          start: f.start,
          end: f.end,
          hall: f.hall,
        }))
  );

  return { periods, flexible };
}

export function priorityRank(priority: "high" | "medium" | "low"): number {
  if (priority === "high") return 0;
  if (priority === "medium") return 1;
  return 2;
}

export function humanClock(hhmm: string | null | undefined): string {
  if (!hhmm) return "—";
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
  const date = new Date();
  date.setHours(h, m, 0, 0);
  return date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}
