// src/components/admin/attendance/MonthlyCalendarView.tsx
"use client";

/**
 * Monthly attendance calendar — a real HeroUI Calendar (via the shared
 * StatusCalendar component) with per-day status colours and month/year
 * navigation. Clicking a day calls onSelectDate, which drives the shared
 * roster query: the calendar selection is the single source of truth for the
 * selected attendance date.
 */
import { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { StatusCalendar, type CellStatus } from "@/components/shared/StatusCalendar";
import { fetchAttendanceCalendar } from "@/lib/attendance/api";
import { STATUS_TONE, type CalendarResponse, type DailyDay } from "@/lib/attendance/types";
import { cn } from "@/lib/utils";

interface Props {
  /** Currently selected date YYYY-MM-DD; owned by the parent page. */
  selectedDate: string;
  onSelectDate: (date: string) => void;
  memberType?: string;
}

function toCellStatus(day: DailyDay | undefined): CellStatus {
  if (!day) return "none";
  switch (day.status) {
    case "present":
    case "late":
    case "partial":
      return "present";
    case "absent":
      return "absent";
    case "excused":
      return "custom"; // holiday / approved exemption → blue "event" tone
    case "pending":
      return "unmarked";
    default:
      return "none";
  }
}

function dayTitle(day: DailyDay | undefined): string | undefined {
  if (!day) return undefined;
  if (day.isHoliday) return day.holidayReason ?? "Holiday";
  const parts: string[] = [];
  if (day.present > 0) parts.push(`${day.present} present`);
  if (day.late > 0) parts.push(`${day.late} late`);
  if (day.absent > 0) parts.push(`${day.absent} absent`);
  if (day.completionPct != null) parts.push(`${day.completionPct}% complete`);
  return parts.length > 0 ? parts.join(" · ") : undefined;
}

export function MonthlyCalendarView({ selectedDate, onSelectDate, memberType = "all" }: Props) {
  const [month, setMonth] = useState(selectedDate.slice(0, 7));
  const [data, setData] = useState<CalendarResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [year, setYear] = useState(Number(month.slice(0, 4)));

  useEffect(() => {
    setYear(Number(month.slice(0, 4)));
  }, [month]);

  const monthParam = month;
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchAttendanceCalendar({ month: monthParam, memberType }).then((res) => {
      if (cancelled) return;
      setData(res);
      setLoading(false);
      if (!res) setError("Failed to load monthly attendance");
    });
    return () => {
      cancelled = true;
    };
  }, [monthParam, memberType]);

  const dayMap = useMemo<Map<string, DailyDay>>(() => {
    const m = new Map<string, DailyDay>();
    for (const d of data?.days ?? []) m.set(d.date, d);
    return m;
  }, [data]);

  const summary = data?.summary;
  const monthLabel = new Date(year, Number(monthParam.slice(5, 7)) - 1, 15).toLocaleDateString(
    "en-IN",
    { month: "long", year: "numeric" },
  );

  const years = useMemo(() => {
    const current = new Date().getFullYear();
    return Array.from({ length: 5 }, (_, i) => current - 1 + i);
  }, []);

  const legend = [
    { status: "present" as CellStatus },
    { status: "absent" as CellStatus },
    { status: "custom" as CellStatus },
    { status: "unmarked" as CellStatus },
  ];

  return (
    <section className="surface-card min-w-0 bg-bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h2 className="text-sm font-semibold text-text-primary">Monthly attendance — {monthLabel}</h2>
        <div className="flex items-center gap-3 text-xs text-text-muted">
          <select
            value={year}
            onChange={(e) => {
              const y = Number(e.target.value);
              setYear(y);
              setMonth(`${y}-${monthParam.slice(5, 7)}`);
            }}
            aria-label="Year"
            className="rounded-md border border-border bg-bg-surface px-2 py-1 text-xs text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          {summary && (
            <>
              <span>
                <strong className="tabular-nums text-action-success">{summary.present}</strong> present days
              </span>
              <span>
                <strong className="tabular-nums text-action-danger">{summary.absent}</strong> absent
              </span>
              <span>
                <strong className="tabular-nums text-action-info">{summary.off}</strong> holidays
              </span>
              {summary.completionPct != null && (
                <span>
                  avg <strong className="tabular-nums text-text-primary">{summary.completionPct}%</strong>
                </span>
              )}
            </>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 p-10 text-sm text-text-muted">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading calendar…
        </div>
      ) : error ? (
        <div className="p-10 text-center text-sm text-action-danger">{error}</div>
      ) : (
        <div className="p-4">
          <StatusCalendar
            selected={selectedDate}
            onSelect={onSelectDate}
            month={monthParam}
            onMonthChange={(m) => {
              setMonth(m);
              setYear(Number(m.slice(0, 4)));
            }}
            statusOf={(iso) => {
              const day = dayMap.get(iso);
              return { status: toCellStatus(day), title: dayTitle(day) };
            }}
            legend={legend}
          />
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-text-muted">
            {(Object.keys(STATUS_TONE) as Array<keyof typeof STATUS_TONE>)
              .filter((s) => s !== "not_scheduled")
              .map((s) => (
                <span key={s} className="inline-flex items-center gap-1.5">
                  <span className={cn("size-2.5 rounded-full border", STATUS_TONE[s].className)} aria-hidden="true" />
                  {STATUS_TONE[s].label}
                </span>
              ))}
          </div>
        </div>
      )}
    </section>
  );
}
