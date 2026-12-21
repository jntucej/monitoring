"use client";

/**
 * MyTimetableCard — the timetable for the classes a faculty is assigned to.
 *
 * Sourced from the same `/api/faculty/state` schedule the rest of the app
 * uses: each weekly day lists the periods, and this card keeps only the
 * classes in the caller's scope (from /api/faculty/my-classes). A faculty
 * assigned to a class therefore sees that class's actual timetable here, not
 * just their own row.
 */

import React, { useMemo } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/EmptyState";
import { FocusOption } from "@/hooks/useMyClassesFocus";
import { CalendarDays } from "lucide-react";
import { FacultyCard } from "@/components/faculty/shared/FacultyUI";
import { dayNameForWeekdayNumber } from "@/lib/timetable-slots";

interface ScheduleDay {
  day: number;
  periods: {
    periodNo: number;
    start: string;
    end: string;
    hall: string | null;
    className: string;
  }[];
}

export function MyTimetableCard({
  focusOptions,
  schedule,
  focusClassId,
}: {
  focusOptions: FocusOption[];
  schedule: ScheduleDay[] | undefined;
  /** When set (e.g. ?class= from the profile), show only that class's periods. */
  focusClassId?: string;
}) {
  const myLabels = useMemo(
    () => new Set(focusOptions.map((o) => o.className)),
    [focusOptions],
  );

  const focusLabel = useMemo(
    () =>
      focusOptions.find((o) => o.classId === focusClassId)?.className ?? null,
    [focusOptions, focusClassId],
  );

  const days = useMemo(() => {
    if (!schedule) return [];
    return schedule
      .filter((d) => d.periods.length > 0)
      .map((d) => ({
        ...d,
        periods: d.periods.filter((p) =>
          focusLabel ? p.className === focusLabel : myLabels.has(p.className),
        ),
      }))
      .filter((d) => d.periods.length > 0)
      .sort((a, b) => a.day - b.day);
  }, [schedule, myLabels, focusLabel]);

  const title = focusLabel
    ? `${focusLabel} timetable`
    : "My classes' timetable";

  return (
    <FacultyCard title={title} icon={CalendarDays}>
      {focusOptions.length === 0 ? (
        <EmptyState
          title="No classes assigned yet"
          description="Once you are assigned to a class, its timetable appears here."
        />
      ) : days.length === 0 ? (
        <EmptyState
          title="No timetable periods"
          description={
            focusLabel
              ? `No weekly periods are scheduled for ${focusLabel} yet.`
              : "No weekly periods are scheduled for your classes yet."
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {days.map((d) => (
            <div
              key={d.day}
              className="rounded-xl border border-border bg-bg-elevated p-3"
            >
              <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-muted">
                {dayNameForWeekdayNumber(d.day)}
              </div>
              <ul className="space-y-1">
                {d.periods.map((p, i) => (
                  <li key={i}>
                    <Link
                      href={`/faculty/periods/${p.periodNo}`}
                      className="group flex min-h-11 items-center justify-between gap-2 rounded-lg px-2 py-1.5 transition-colors hover:bg-bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Badge
                          variant="entry"
                          dot={false}
                          className="shrink-0 text-[9px]"
                        >
                          P{p.periodNo}
                        </Badge>
                        <span className="truncate text-xs font-medium text-text-primary">
                          {p.className}
                        </span>
                      </span>
                      <span className="shrink-0 text-xs tabular-nums text-text-muted">
                        {p.start}–{p.end}
                        {p.hall ? ` · ${p.hall}` : ""}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </FacultyCard>
  );
}
