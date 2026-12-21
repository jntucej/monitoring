"use client";

import { Suspense, useMemo } from "react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { PageLoading } from "@/components/shared/LoadingStates";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { useApiResource } from "@/hooks/useApiResource";
import {
  AlertTriangle,
  CalendarDays,
  Clock,
  Inbox,
  Loader2,
  MapPin,
  RefreshCw,
  User,
} from "lucide-react";

interface TimetablePeriod {
  classId: string;
  className: string | null;
  periodNo: number;
  start: string;
  end: string;
  slotLabel: string | null;
  hall: string | null;
  faculty: string;
  subject: string | null;
  status: string;
}

interface TimetableDay {
  dayOfWeek: number;
  label: string;
  isHoliday: boolean;
  holidayReason: string | null;
  periods: TimetablePeriod[];
}

interface TimetableResponse {
  success: boolean;
  data?: {
    week: string;
    days: TimetableDay[];
  };
  error?: string;
}

function StudentTimetableInner() {
  const { data, loading, error, refresh } = useApiResource<TimetableResponse>(
    "/api/student/timetable",
    { ttlMs: 60_000 },
  );

  const payload = data?.success ? data.data : undefined;
  const days = payload?.days ?? [];

  // Monday-first display derived from the payload's own weekday number
  // (0 = Sunday .. 6 = Saturday) — no hardcoded day-name array here.
  const orderedDays = useMemo(
    () =>
      [...days].sort(
        (a, b) => ((a.dayOfWeek + 6) % 7) - ((b.dayOfWeek + 6) % 7),
      ),
    [days],
  );
  const visibleDays = useMemo(
    () => orderedDays.filter((d) => d.periods.length > 0 || d.isHoliday),
    [orderedDays],
  );
  const holidayDays = useMemo(
    () => orderedDays.filter((d) => d.isHoliday),
    [orderedDays],
  );
  const periodCount = useMemo(
    () => days.reduce((sum, d) => sum + d.periods.length, 0),
    [days],
  );
  const hasAny = periodCount > 0;

  return (
    <div className="space-y-4 min-w-0">
      <ContextSituationBar
        roleLabel="Student"
        purpose="View your class weekly timetable: subjects, faculty, rooms, and time slots."
        why="Knowing your schedule helps you plan attendance and avoid missed classes."
        contextLabel="Class Timetable"
        statusTone={hasAny ? "ok" : "info"}
        statusSummary={
          hasAny
            ? `${periodCount} periods scheduled this week`
            : "No timetable published yet."
        }
        primaryAction={{
          label: "Today's Classes",
          href: "/student/today-class",
        }}
        secondaryActions={[
          { label: "Attendance", href: "/student/attendance" },
        ]}
      />

      {holidayDays.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 space-y-1">
          <div className="font-semibold">Holidays this week — no classes:</div>
          <ul className="list-disc list-inside">
            {holidayDays.map((d) => (
              <li key={d.dayOfWeek}>
                <span className="font-medium">{d.label}</span> —{" "}
                {d.holidayReason ?? "Holiday"}
              </li>
            ))}
          </ul>
        </div>
      )}

      <WidgetBoundary name="StudentTimetable" title="Weekly Timetable">
        <div className="p-4 min-w-0">
          {loading ? (
            <div className="flex items-center gap-2 text-sm text-text-muted py-6 justify-center">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading timetable…
            </div>
          ) : error ? (
            <div className="flex flex-col items-center gap-3 py-8 text-text-muted">
              <AlertTriangle className="w-8 h-8 text-action-warning" />
              <p className="text-sm">
                Could not load your timetable. Please try again.
              </p>
              <button
                type="button"
                onClick={() => void refresh()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-2 text-xs font-semibold text-text-primary hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Retry
              </button>
            </div>
          ) : visibleDays.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-8 text-text-muted">
              <Inbox className="w-8 h-8 opacity-40" />
              <p className="text-sm">
                No timetable published for your class yet.
              </p>
              <p className="text-xs">
                Contact your department timetable coordinator.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 lg:grid-cols-2">
              {visibleDays.map((day) => (
                <section
                  key={day.dayOfWeek}
                  className="rounded-xl border border-border bg-bg-surface overflow-hidden"
                  aria-label={`${day.label} timetable`}
                >
                  <header className="flex items-center justify-between gap-2 border-b border-border bg-bg-elevated px-4 py-2.5">
                    <h3 className="text-sm font-semibold text-text-primary flex items-center gap-1.5">
                      <CalendarDays className="w-4 h-4 text-action-primary" />{" "}
                      {day.label}
                    </h3>
                    {day.isHoliday ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        {day.holidayReason ?? "Holiday"}
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium text-text-muted">
                        {day.periods.length}{" "}
                        {day.periods.length === 1 ? "period" : "periods"}
                      </span>
                    )}
                  </header>
                  {day.periods.length === 0 ? (
                    <p className="px-4 py-4 text-xs text-text-muted">
                      No classes scheduled.
                    </p>
                  ) : (
                    <ul className="divide-y divide-border">
                      {day.periods.map((p, idx) => (
                        <li
                          key={`${p.classId}-${p.periodNo}-${idx}`}
                          className="flex flex-col gap-1.5 px-4 py-3 sm:flex-row sm:items-center sm:gap-4"
                        >
                          <div className="flex items-center gap-2 sm:w-28 sm:shrink-0">
                            <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-md bg-action-primary/10 px-1.5 text-xs font-bold text-action-primary">
                              {p.slotLabel ?? `P${p.periodNo}`}
                            </span>
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-text-primary break-words">
                              {p.subject ?? "—"}
                            </p>
                            <p className="text-xs text-text-secondary truncate">
                              {p.className ?? "Class"}
                            </p>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary sm:w-56 sm:shrink-0">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              {p.start || "—"}–{p.end || "—"}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <User className="w-3.5 h-3.5" />
                              {p.faculty || "TBA"}
                            </span>
                            {p.hall && (
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5" />
                                {p.hall}
                              </span>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              ))}
            </div>
          )}
        </div>
      </WidgetBoundary>

      <DrillDownNav links={[{ href: "/student", label: "Home" }]} />
    </div>
  );
}

export default function StudentTimetablePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <StudentTimetableInner />
    </Suspense>
  );
}
