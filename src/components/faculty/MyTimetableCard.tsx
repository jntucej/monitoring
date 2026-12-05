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
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/EmptyState";
import { FocusOption } from "@/hooks/useMyClassesFocus";
import { CalendarDays } from "lucide-react";

const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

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
    () => focusOptions.find((o) => o.classId === focusClassId)?.className ?? null,
    [focusOptions, focusClassId],
  );

  const days = useMemo(() => {
    if (!schedule) return [];
    return schedule
      .filter((d) => d.periods.length > 0)
      .map((d) => ({
        ...d,
        periods: d.periods.filter(
          (p) =>
            (focusLabel ? p.className === focusLabel : myLabels.has(p.className)),
        ),
      }))
      .filter((d) => d.periods.length > 0)
      .sort((a, b) => a.day - b.day);
  }, [schedule, myLabels, focusLabel]);

  const title = focusLabel
    ? `${focusLabel} timetable`
    : "My classes' timetable";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-sm font-semibold">
          <CalendarDays className="h-4 w-4 text-slate-400" />
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent>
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
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {days.map((d) => (
              <div key={d.day} className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <div className="mb-2 text-xs font-semibold text-slate-500">{DAY_NAMES[d.day] ?? `Day ${d.day}`}</div>
                <ul className="space-y-1.5">
                  {d.periods.map((p, i) => (
                    <li key={i} className="text-xs">
                      <Link
                        href={`/faculty/periods/${p.periodNo}`}
                        className="group flex items-center justify-between gap-2 rounded px-1.5 py-1 hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <span className="flex items-center gap-1.5">
                          <Badge variant="entry" dot={false} className="text-[9px]">P{p.periodNo}</Badge>
                          <span className="text-slate-700 group-hover:text-slate-900 dark:text-slate-200">{p.className}</span>
                        </span>
                        <span className="text-slate-400">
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
      </CardContent>
    </Card>
  );
}