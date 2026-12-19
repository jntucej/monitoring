"use client";

/**
 * Reactive month calendar for a status-keyed daily series (attendance, class
 * days, academic events…). A real HeroUI Calendar — not circles — with
 * semantic per-day cell colors. `statusOf` is called for every day of the
 * rendered month; unknown days render neutral.
 */
import * as React from "react";
import { Calendar } from "@heroui/react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type CellStatus = "present" | "absent" | "unmarked" | "custom" | "none";

interface StatusColor {
  bg: string;
  text: string;
  ring: string;
  dot: string;
  label: string;
}

const STATUS_COLORS: Record<CellStatus, StatusColor> = {
  present: {
    bg: "bg-action-success/15",
    text: "text-action-success",
    ring: "ring-action-success/50",
    dot: "bg-action-success",
    label: "Present",
  },
  absent: {
    bg: "bg-action-danger/15",
    text: "text-action-danger",
    ring: "ring-action-danger/50",
    dot: "bg-action-danger",
    label: "Absent",
  },
  unmarked: {
    bg: "bg-bg-surface",
    text: "text-text-muted",
    ring: "ring-border",
    dot: "bg-bg-surface ring-1 ring-border",
    label: "Unmarked",
  },
  custom: {
    bg: "bg-action-info/15",
    text: "text-action-info",
    ring: "ring-action-info/50",
    dot: "bg-action-info",
    label: "Event",
  },
  none: {
    bg: "",
    text: "text-text-secondary",
    ring: "ring-border",
    dot: "bg-transparent",
    label: "No data",
  },
};

export interface StatusCalendarProps {
  /** ISO YYYY-MM-DD — the focused/selected day. */
  selected: string;
  onSelect: (date: string) => void;
  /** Map an ISO day to a status. */
  statusOf: (isoDate: string) => { status: CellStatus; title?: string };
  /** 'YYYY-MM' — month to render. */
  month: string;
  onMonthChange: (month: string) => void;
  legend?: Array<{ status: CellStatus }>;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function StatusCalendar({
  selected,
  onSelect,
  statusOf,
  month,
  onMonthChange,
  legend,
}: StatusCalendarProps) {
  const [yy, mm] = month.split("-").map(Number);
  const dayNum = Number(selected.slice(8, 10)) || 1;
  const selDate = new Date(yy, mm - 1, dayNum);
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;

  const changeMonth = (dir: number) => {
    const d = new Date(yy, mm - 1 + dir, 1);
    onMonthChange(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  };

  const legendItems = legend ?? [
    { status: "present" },
    { status: "absent" },
    { status: "unmarked" },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-[auto_1fr] gap-4 items-start">
      <div className="rounded-lg overflow-hidden border border-border bg-bg-elevated p-2 min-w-[280px]">
        <div className="flex items-center justify-between px-2 py-1.5">
          <button
            type="button"
            onClick={() => changeMonth(-1)}
            className="rounded p-1 text-text-muted hover:text-text-primary hover:bg-bg-surface"
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <p className="text-sm font-semibold text-text-primary">
            {new Date(yy, mm - 1, 1).toLocaleString("en", { month: "long", year: "numeric" })}
          </p>
          <button
            type="button"
            onClick={() => changeMonth(1)}
            className="rounded p-1 text-text-muted hover:text-text-primary hover:bg-bg-surface"
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <Calendar.Root
          value={selDate}
          onChange={(v: Date) =>
            onSelect(`${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`)
          }
          visibleDuration={{ months: 1 }}
          firstDayOfWeek="mon"
          className="w-full text-sm"
        >
          <Calendar.Grid>
            <Calendar.GridHeader>
              <Calendar.HeaderCell key="mon">Mon</Calendar.HeaderCell>
              <Calendar.HeaderCell key="tue">Tue</Calendar.HeaderCell>
              <Calendar.HeaderCell key="wed">Wed</Calendar.HeaderCell>
              <Calendar.HeaderCell key="thu">Thu</Calendar.HeaderCell>
              <Calendar.HeaderCell key="fri">Fri</Calendar.HeaderCell>
              <Calendar.HeaderCell key="sat">Sat</Calendar.HeaderCell>
              <Calendar.HeaderCell key="sun">Sun</Calendar.HeaderCell>
            </Calendar.GridHeader>
            <Calendar.GridBody className="gap-0.5">
              {(date) => {
                const d = new Date(date.year, date.month - 1, date.day);
                const iso = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
                const { status, title } = statusOf(iso);
                const colors = STATUS_COLORS[status] ?? STATUS_COLORS.none;
                const isSel = iso === selected;
                const isToday = iso === todayIso;
                return (
                  <Calendar.Cell
                    key={iso}
                    date={new Date(d)}
                    className={cn("relative h-full", status && "cursor-pointer")}
                  >
                    <span
                      className={cn(
                        "flex size-8 items-center justify-center rounded-full text-xs font-medium transition-colors",
                        colors.bg,
                        colors.text,
                        isSel && `ring-2 ${colors.ring}`,
                        isToday && !isSel && "ring-1 ring-border",
                        status === "none" && "text-text-muted"
                      )}
                      title={title ?? iso}
                    >
                      {date.day}
                    </span>
                  </Calendar.Cell>
                );
              }}
            </Calendar.GridBody>
          </Calendar.Grid>
        </Calendar.Root>

        <div className="flex flex-wrap items-center gap-3 px-2 pt-2 text-xs text-text-muted">
          {legendItems.map((l) => (
            <span key={l.status} className="inline-flex items-center gap-1.5">
              <span className={cn("size-2 rounded-full", STATUS_COLORS[l.status].dot)} />
              {STATUS_COLORS[l.status].label}
            </span>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-border bg-bg-elevated p-4 min-h-[180px]">
        <p className="text-xs font-medium uppercase tracking-wide text-text-muted">
          {new Date(selected + "T00:00:00").toLocaleDateString("en", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </p>
        <DayDetail statusOf={statusOf} iso={selected} />
      </div>
    </div>
  );
}

function DayDetail({ statusOf, iso }: { statusOf: StatusCalendarProps["statusOf"]; iso: string }) {
  const { status, title } = statusOf(iso);
  const colors = STATUS_COLORS[status] ?? STATUS_COLORS.none;
  if (status === "none" || status === undefined) {
    return <p className="mt-3 text-xs text-text-muted">No record for this day.</p>;
  }
  return (
    <div className="mt-3 space-y-2">
      <span
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold",
          colors.bg,
          colors.text
        )}
      >
        <span className={cn("size-1.5 rounded-full", colors.dot)} />
        {colors.label}
      </span>
      {title && <p className="text-xs text-text-secondary">{title}</p>}
    </div>
  );
}
