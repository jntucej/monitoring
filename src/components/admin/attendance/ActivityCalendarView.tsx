// src/components/admin/attendance/ActivityCalendarView.tsx
"use client";

/**
 * Historical attendance heatmap (per member or campus-wide), rendered as a
 * GitHub-style contribution grid built with the repo's design tokens —
 * no new visualization dependency. Day cells are sized for a 365-day year
 * grid; clicking a day drives the shared roster query.
 */
import { useEffect, useMemo, useState } from "react";
import { Loader2, TrendingUp } from "lucide-react";
import { fetchAttendanceActivity } from "@/lib/attendance/api";
import type { ActivityResponse } from "@/lib/attendance/types";
import { cn } from "@/lib/utils";

interface Props {
  memberId?: string;
  year?: number;
  onSelectDate?: (date: string) => void;
}

/**
 * Heatmap level → token. The spec's mapping (95–100 → 4, 85–94 → 3,
 * 75–84 → 2, <75 → 1, no schedule → 0) mapped onto the repo's action tones.
 */
function rateToLevel(rate: number | null): 0 | 1 | 2 | 3 | 4 {
  if (rate == null) return 0;
  if (rate >= 95) return 4;
  if (rate >= 85) return 3;
  if (rate >= 75) return 2;
  if (rate > 0) return 1;
  return 0;
}

const LEVEL_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: "bg-bg-elevated",
  1: "bg-action-danger/40",
  2: "bg-action-warning/60",
  3: "bg-action-success/70",
  4: "bg-action-success",
};

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function ActivityCalendarView({ memberId, year, onSelectDate }: Props) {
  const [data, setData] = useState<ActivityResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchAttendanceActivity({ memberId, year }).then((res) => {
      if (cancelled) return;
      setData(res);
      setLoading(false);
      if (!res) setError("Failed to load activity data");
    });
    return () => {
      cancelled = true;
    };
  }, [memberId, year]);

  // Group days by week (Sunday columns) to render a GitHub-style grid.
  const weeks = useMemo(() => {
    if (!data || data.days.length === 0) return [];
    const dayMap = new Map(data.days.map((d) => [d.date, d]));
    const weeks: Array<Array<{ date: string; rate: number | null } | null>> = [];

    const yearStart = `${data.year}-01-01`;
    const start = new Date(yearStart + "T00:00:00Z");
    // Pad leading days so the first week starts on a Sunday.
    const lead = start.getUTCDay();
    const totalDays = data.days.length;

    let cursor = start.getTime() - lead * 86_400_000;
    while (cursor < new Date(`${data.year + 1}-01-01T00:00:00Z`).getTime()) {
      const week: Array<{ date: string; rate: number | null } | null> = [];
      for (let d = 0; d < 7; d++) {
        const dt = new Date(cursor);
        const iso = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(
          dt.getUTCDate(),
        ).padStart(2, "0")}`;
        if (iso >= yearStart && iso < `${data.year + 1}-01-01`) {
          const rec = dayMap.get(iso);
          week.push(rec ? { date: iso, rate: rec.rate } : { date: iso, rate: null });
        } else {
          week.push(null);
        }
        cursor += 86_400_000;
      }
      if (week.some((c) => c !== null)) weeks.push(week);
    }
    return weeks;
  }, [data]);

  const monthLabels = useMemo(() => {
    if (!data) return [];
    const seen = new Map<string, number>();
    for (let i = 0; i < weeks.length; i++) {
      const day = weeks[i]?.find((c) => c !== null);
      if (day) {
        const m = day.date.slice(0, 7);
        if (!seen.has(m)) seen.set(m, i);
      }
    }
    return Array.from(seen.entries()).map(([m, idx]) => ({ label: MONTH_LABELS[Number(m.slice(5, 7)) - 1], idx }));
  }, [data, weeks]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 p-10 text-sm text-text-muted">
        <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading activity…
      </div>
    );
  }
  if (error) return <div className="p-10 text-center text-sm text-action-danger">{error}</div>;

  const streak = data?.streak;

  return (
    <div className="space-y-4">
      {streak && (
        <div className="flex flex-wrap items-center gap-4 text-xs text-text-muted">
          <span className="inline-flex items-center gap-1.5">
            <TrendingUp className="size-4 text-action-success" aria-hidden="true" />
            Current streak: <strong className="tabular-nums text-text-primary">{streak.current} days</strong>
          </span>
          <span>
            Best: <strong className="tabular-nums text-text-primary">{streak.best} days</strong>
          </span>
          <span>
            Scope: <strong className="text-text-primary">{memberId ? "Member" : "Campus"}</strong> ·{" "}
            {data?.year}
          </span>
        </div>
      )}

      <div className="overflow-x-auto">
        <div className="inline-block min-w-max">
          <div className="mb-1 flex gap-[3px] pl-0">
            {weeks.map((w, i) => (
              <div key={i} className="w-[14px] text-center text-[10px] text-text-muted">
                {monthLabels.find((m) => m.idx === i)?.label ?? ""}
              </div>
            ))}
          </div>
          <div className="flex gap-[3px]">
            {weeks.map((week, wi) => (
              <div key={wi} className="flex flex-col gap-[3px]">
                {week.map((cell, ci) =>
                  cell === null ? (
                    <span key={ci} className="size-[12px] rounded-[2px] bg-transparent" />
                  ) : (
                    <button
                      key={ci}
                      type="button"
                      onClick={() => onSelectDate?.(cell.date)}
                      title={`${cell.date} — ${cell.rate == null ? "no scheduled sessions" : `${cell.rate}% attendance`}`}
                      className={cn(
                        "size-[12px] rounded-[2px] transition-transform hover:scale-125",
                        LEVEL_CLASSES[rateToLevel(cell.rate)],
                      )}
                      aria-label={`${cell.date}: ${cell.rate == null ? "no scheduled sessions" : `${cell.rate}% attendance`}`}
                    />
                  ),
                )}
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-center gap-2 text-xs text-text-muted">
            <span>Low</span>
            {([0, 1, 2, 3, 4] as const).map((l) => (
              <span key={l} className={cn("size-2.5 rounded-[2px]", LEVEL_CLASSES[l])} />
            ))}
            <span>High</span>
          </div>
        </div>
      </div>
    </div>
  );
}
