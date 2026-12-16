"use client";

import dynamic from "next/dynamic";
import type {
  ExamTypePoint,
  MonthlyPoint,
  TermPoint,
  WeekdayPoint,
} from "./charts";

function ChartSkeleton({ className = "h-[200px]" }: { className?: string }) {
  return (
    <div
      className={`w-full animate-pulse rounded-xl border border-border/60 bg-bg-elevated ${className}`}
      aria-hidden
    />
  );
}

/**
 * Recharts lives in a late-loaded client chunk. The dashboard's first-load JS
 * stays free of the charting library; each slot paints a skeleton meanwhile.
 */
export const AttendanceTrendChart = dynamic(
  () => import("./charts").then((mod) => mod.AttendanceTrendChart),
  { ssr: false, loading: () => <ChartSkeleton className="h-[200px]" /> },
);

export const WeekdayPatternChart = dynamic(
  () => import("./charts").then((mod) => mod.WeekdayPatternChart),
  { ssr: false, loading: () => <ChartSkeleton className="h-[180px]" /> },
);

export const ExamTypeChart = dynamic(
  () => import("./charts").then((mod) => mod.ExamTypeChart),
  { ssr: false, loading: () => <ChartSkeleton className="h-[180px]" /> },
);

export const TermTrendChart = dynamic(
  () => import("./charts").then((mod) => mod.TermTrendChart),
  { ssr: false, loading: () => <ChartSkeleton className="h-[180px]" /> },
);

export type { ExamTypePoint, MonthlyPoint, TermPoint, WeekdayPoint };
