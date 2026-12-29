"use client";

/**
 * PrincipalWeeklyTimetable — Principal academics timetable.
 * Self-contained (no shared component). Fetches /api/vp/academics/schedule
 * (principal/admin/sysadmin) and renders a responsive week: desktop Mon–Sun grid
 * per department/class, mobile day-picker + per-day class list. Marks today's
 * in-progress/upcoming periods.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { toISTDateForCron } from "@/lib/class-session";

type RowStatus =
  | "in_progress"
  | "upcoming"
  | "past"
  | "scheduled"
  | "substituted"
  | "cancelled"
  | "holiday";

interface PeriodVM {
  id: string;
  date: string;
  day: number; // 1=Mon..7=Sun
  periodNo: number;
  start: string;
  end: string;
  facultyName: string;
  hall: string;
  status: RowStatus;
}

interface ClassVM {
  id: string;
  name: string;
  section: string;
  year: number;
  classTeacherName: string;
  periods: PeriodVM[];
}

interface DepartmentVM {
  code: string;
  name: string;
  hodName: string;
  classes: ClassVM[];
}

interface ScheduleResp {
  weekStart: string;
  weekEnd: string;
  today: string;
  departments: DepartmentVM[];
}

type TodayItem = PeriodVM & { dept: string; cls: string };

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const STATUS_STYLES: Record<
  RowStatus,
  { cell: string; pill: string; label: string }
> = {
  in_progress: {
    cell: "bg-emerald-500/15 ring-1 ring-inset ring-emerald-500/40",
    pill: "bg-emerald-600 text-white",
    label: "In progress",
  },
  upcoming: {
    cell: "bg-sky-500/10",
    pill: "bg-sky-600 text-white",
    label: "Upcoming",
  },
  past: {
    cell: "bg-bg-elevated text-text-muted",
    pill: "bg-neutral-300 text-white",
    label: "Past",
  },
  scheduled: {
    cell: "bg-bg-surface",
    pill: "bg-neutral-300 text-white",
    label: "Scheduled",
  },
  substituted: {
    cell: "bg-amber-500/15 ring-1 ring-inset ring-amber-500/40",
    pill: "bg-amber-600 text-white",
    label: "Substituted",
  },
  cancelled: {
    cell: "bg-neutral-200/60 line-through text-text-muted",
    pill: "bg-neutral-400 text-white",
    label: "Cancelled",
  },
  holiday: {
    cell: "bg-neutral-200/50 text-text-muted",
    pill: "bg-neutral-400 text-white",
    label: "Holiday",
  },
};

function toMonday(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  const dow = d.getUTCDay();
  d.setUTCDate(d.getUTCDate() + (dow === 0 ? -6 : 1 - dow));
  return d.toISOString().slice(0, 10);
}

function addDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  });
}

function shortName(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length <= 1) return name;
  return `${parts[0]} ${parts[parts.length - 1][0]}.`;
}

export function PrincipalWeeklyTimetable() {
  const [weekStart, setWeekStart] = useState(() =>
    toMonday(toISTDateForCron(new Date())),
  );
  const [data, setData] = useState<ScheduleResp | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mobileDay, setMobileDay] = useState(0);

  const load = useCallback(async (ws: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/vp/academics/schedule?weekStart=${ws}`, {
        credentials: "include",
        headers: getAuthHeaders(),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success)
        throw new Error(json?.message ?? `HTTP ${res.status}`);
      setData(json.data as ScheduleResp);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load timetable");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(weekStart);
  }, [weekStart, load]);

  const weekLabel = useMemo(
    () =>
      data ? `${shortDate(data.weekStart)} – ${shortDate(data.weekEnd)}` : "",
    [data],
  );

  const todayIdx = data
    ? Math.round(
        (new Date(`${data.today}T00:00:00Z`).getTime() -
          new Date(`${data.weekStart}T00:00:00Z`).getTime()) /
          86_400_000,
      )
    : 0;

  useEffect(() => {
    if (data) setMobileDay(todayIdx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.weekStart]);

  const todayStrip = useMemo(() => {
    if (!data)
      return {
        running: [] as TodayItem[],
        upcoming: [] as TodayItem[],
        scheduledToday: [] as TodayItem[],
        scheduledWeek: [] as TodayItem[],
      };
    const running: TodayItem[] = [];
    const upcoming: TodayItem[] = [];
    const scheduledToday: TodayItem[] = [];
    const scheduledWeek: TodayItem[] = [];
    for (const dept of data.departments) {
      for (const cls of dept.classes) {
        for (const p of cls.periods) {
          const item = { ...p, dept: dept.code, cls: cls.name };
          if (p.date === data.today) {
            if (p.status === "in_progress") running.push(item);
            else if (p.status === "upcoming") upcoming.push(item);
            else if (p.status === "scheduled") scheduledToday.push(item);
          } else if (p.status === "scheduled") {
            scheduledWeek.push(item);
          }
        }
      }
    }
    return { running, upcoming, scheduledToday, scheduledWeek };
  }, [data]);

  const shiftWeek = (delta: number) =>
    setWeekStart((w) => addDays(w, delta * 7));

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-text-primary">
            Campus timetable — classes running &amp; scheduled
          </h2>
          <p className="text-xs text-text-muted">
            All departments, week view. Today&apos;s cells are live (in progress
            / upcoming).
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => shiftWeek(-1)}
            className="rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-sm text-text-primary hover:bg-bg-elevated"
            aria-label="Previous week"
          >
            ‹
          </button>
          <div className="px-2 text-center">
            <div className="text-sm font-medium text-text-primary">
              {weekLabel || "—"}
            </div>
            {data && (
              <div className="text-[11px] text-text-muted">
                Today: {shortDate(data.today)} (IST)
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => shiftWeek(1)}
            className="rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-sm text-text-primary hover:bg-bg-elevated"
            aria-label="Next week"
          >
            ›
          </button>
          <button
            type="button"
            onClick={() => setWeekStart(toMonday(toISTDateForCron(new Date())))}
            className="ml-1 rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-sm text-text-primary hover:bg-bg-elevated"
          >
            Today
          </button>
        </div>
      </div>

      {loading && (
        <div className="h-40 animate-pulse rounded-xl border border-border bg-bg-surface" />
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-text-error/40 bg-text-error/5 p-3 text-sm text-text-error"
        >
          {error}
        </div>
      )}

      {data && !loading && (
        <>
          <div className="rounded-xl border border-border bg-bg-elevated p-3">
            <div className="mb-2 flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-text-secondary">
                Today at a glance
              </span>
              <span
                className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500"
                aria-hidden="true"
              />
            </div>
            {todayStrip.running.length === 0 &&
            todayStrip.upcoming.length === 0 ? (
              <p className="text-xs text-text-muted">
                No classes in progress or scheduled later today.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {todayStrip.running.map((p) => (
                  <span
                    key={p.id}
                    className={`rounded-full px-2.5 py-1 text-xs ${STATUS_STYLES.in_progress.pill}`}
                  >
                    <b>{p.cls}</b> · P{p.periodNo} · {p.start}–{p.end} ({p.dept}
                    )
                  </span>
                ))}
                {todayStrip.upcoming.map((p) => (
                  <span
                    key={p.id}
                    className={`rounded-full px-2.5 py-1 text-xs ${STATUS_STYLES.upcoming.pill}`}
                  >
                    Next <b>{p.cls}</b> · P{p.periodNo} · {p.start}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Running now vs scheduled summary */}
          <div className="grid grid-cols-2 gap-2">
            <div
              className={`rounded-xl border p-3 ${
                todayStrip.running.length > 0
                  ? "border-emerald-500/40 bg-emerald-50/20"
                  : "border-border bg-bg-surface"
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <span
                  className="h-2 w-2 rounded-full bg-emerald-600 animate-pulse"
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold text-emerald-700">
                  Running now
                </span>
              </div>
              {todayStrip.running.length === 0 ? (
                <p className="text-[11px] text-text-muted">
                  No classes in progress today.
                </p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {todayStrip.running.map((p) => (
                    <li key={p.id} className="text-text-primary">
                      <b>{p.cls}</b>{" "}
                      <span className="text-text-muted">
                        · P{p.periodNo} {p.start}–{p.end}
                      </span>{" "}
                      <span className="text-xs text-emerald-600">
                        ({p.dept})
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="rounded-xl border border-border bg-bg-surface p-3">
              <div className="flex items-center gap-2 mb-1">
                <span
                  className="h-2 w-2 rounded-full bg-sky-600"
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold text-sky-700">
                  Scheduled today
                </span>
              </div>
              {todayStrip.scheduledToday.length === 0 ? (
                <p className="text-[11px] text-text-muted">
                  No classes scheduled today.
                </p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {todayStrip.scheduledToday.map((p) => (
                    <li key={p.id} className="text-text-primary">
                      <b>{p.cls}</b>{" "}
                      <span className="text-text-muted">
                        · P{p.periodNo} {p.start}–{p.end}
                      </span>{" "}
                      <span className="text-xs text-text-muted">
                        ({p.dept})
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="col-span-2 rounded-xl border border-border bg-bg-surface p-3">
              <div className="flex items-center gap-2 mb-1">
                <span
                  className="h-2 w-2 rounded-full bg-neutral-600"
                  aria-hidden="true"
                />
                <span className="text-xs font-semibold text-neutral-700">
                  Scheduled rest of week
                </span>
              </div>
              {todayStrip.scheduledWeek.length === 0 ? (
                <p className="text-[11px] text-text-muted">
                  No classes scheduled later this week.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {todayStrip.scheduledWeek.map((p) => (
                    <span
                      key={p.id}
                      className="rounded-full border border-border bg-bg-surface px-2.5 py-1 text-xs text-text-muted"
                    >
                      <b>{p.cls}</b> · P{p.periodNo}{" "}
                      <span className="text-text-muted">
                        ({shortDate(p.date)} {p.dept})
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-3 text-[11px] text-text-muted">
            {(
              [
                "in_progress",
                "upcoming",
                "scheduled",
                "substituted",
                "holiday",
              ] as RowStatus[]
            ).map((s) => (
              <span key={s} className="flex items-center gap-1">
                <span
                  className={`inline-block h-3 w-3 rounded ${STATUS_STYLES[s].cell}`}
                />
                {STATUS_STYLES[s].label}
              </span>
            ))}
          </div>

          {/* Desktop: full week grid */}
          <div className="hidden space-y-3 md:block">
            {data.departments.length === 0 && (
              <p className="rounded-xl border border-border bg-bg-surface p-4 text-sm text-text-muted">
                No timetable entries for this week.
              </p>
            )}
            {data.departments.map((dept) => (
              <div key={dept.code} className="space-y-3">
                <h3 className="border-l-2 border-border pl-2 text-sm font-semibold text-text-primary">
                  {dept.name}{" "}
                  <span className="font-mono text-xs text-text-muted">
                    ({dept.code})
                  </span>
                </h3>
                {dept.classes.map((cls) => {
                  const periodNos = Array.from(
                    new Set(cls.periods.map((p) => p.periodNo)),
                  ).sort((a, b) => a - b);
                  const index = new Map(
                    cls.periods.map((p) => [`${p.day}:${p.periodNo}`, p]),
                  );
                  return (
                    <div
                      key={cls.id}
                      className="overflow-x-auto rounded-xl border border-border bg-bg-surface"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
                        <div className="text-sm font-medium text-text-primary">
                          {cls.name}
                          {cls.section ? (
                            <span className="text-text-muted">
                              {" "}
                              · {cls.section}
                            </span>
                          ) : null}
                        </div>
                        <div className="text-[11px] text-text-muted">
                          Class teacher: {cls.classTeacherName || "—"}
                        </div>
                      </div>
                      <table className="w-full min-w-[640px] border-collapse text-xs">
                        <thead>
                          <tr>
                            <th className="sticky left-0 z-10 w-24 bg-bg-surface px-2 py-1.5 text-left font-medium text-text-muted">
                              Period
                            </th>
                            {DAYS.map((d, i) => {
                              const date = addDays(data.weekStart, i);
                              const isToday = date === data.today;
                              return (
                                <th
                                  key={d}
                                  className={`px-2 py-1.5 text-center font-medium ${isToday ? "text-emerald-600" : "text-text-secondary"}`}
                                >
                                  <div>{d}</div>
                                  <div className="text-[10px] font-normal text-text-muted">
                                    {shortDate(date)}
                                  </div>
                                </th>
                              );
                            })}
                          </tr>
                        </thead>
                        <tbody>
                          {periodNos.map((pn) => (
                            <tr key={pn} className="border-t border-border">
                              <th className="sticky left-0 z-10 bg-bg-surface px-2 py-1 text-left font-normal text-text-muted">
                                P{pn}
                              </th>
                              {DAYS.map((_, dayIdx) => {
                                const day = dayIdx + 1;
                                const p = index.get(`${day}:${pn}`);
                                if (!p)
                                  return (
                                    <td
                                      key={day}
                                      className="border-l border-border/60 p-1 align-top"
                                    />
                                  );
                                const st = STATUS_STYLES[p.status];
                                const isToday = p.date === data.today;
                                return (
                                  <td
                                    key={day}
                                    className={`border-l border-border/60 p-1 align-top ${st.cell} ${
                                      isToday
                                        ? "ring-inset ring-1 ring-emerald-400/60"
                                        : ""
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-1">
                                      <span className="text-[10px] text-text-muted">
                                        {p.start}–{p.end}
                                      </span>
                                      {p.status === "in_progress" && (
                                        <span
                                          className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-600"
                                          aria-label="In progress"
                                        />
                                      )}
                                    </div>
                                    <div className="truncate font-medium text-text-primary">
                                      {p.status === "holiday"
                                        ? "HOL"
                                        : p.status === "cancelled"
                                          ? "—"
                                          : shortName(p.facultyName) || "TBA"}
                                    </div>
                                    {p.hall &&
                                      p.status !== "holiday" &&
                                      p.status !== "cancelled" && (
                                        <div className="truncate text-[10px] text-text-muted">
                                          {p.hall}
                                        </div>
                                      )}
                                    {p.status === "substituted" && (
                                      <div className="text-[10px] text-amber-700">
                                        substituted
                                      </div>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Mobile: day picker + per-day class list */}
          <div className="space-y-3 md:hidden">
            <div className="flex gap-1 overflow-x-auto pb-1">
              {DAYS.map((d, i) => {
                const date = addDays(data.weekStart, i);
                const isToday = date === data.today;
                const active = i === mobileDay;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setMobileDay(i)}
                    aria-pressed={active}
                    className={`shrink-0 rounded-lg px-2.5 py-1.5 text-xs ${
                      active
                        ? "bg-emerald-600 text-white"
                        : "border border-border bg-bg-surface text-text-primary"
                    } ${isToday ? "ring-1 ring-emerald-400" : ""}`}
                  >
                    <div>{d}</div>
                    <div className="text-[10px] opacity-80">
                      {shortDate(date)}
                    </div>
                  </button>
                );
              })}
            </div>

            {data.departments.map((dept) => {
              const classes = dept.classes.filter((cls) =>
                cls.periods.some((p) => p.day === mobileDay + 1),
              );
              if (classes.length === 0) return null;
              return (
                <div key={dept.code} className="space-y-2">
                  <h3 className="border-l-2 border-border pl-2 text-sm font-semibold text-text-primary">
                    {dept.name}{" "}
                    <span className="font-mono text-xs text-text-muted">
                      ({dept.code})
                    </span>
                  </h3>
                  {classes.map((cls) => {
                    const ps = cls.periods
                      .filter((p) => p.day === mobileDay + 1)
                      .sort((a, b) => a.periodNo - b.periodNo);
                    return (
                      <div
                        key={cls.id}
                        className="rounded-xl border border-border bg-bg-surface p-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-sm font-medium text-text-primary">
                            {cls.name}
                            {cls.section ? (
                              <span className="text-text-muted">
                                {" "}
                                · {cls.section}
                              </span>
                            ) : null}
                          </div>
                          <div className="text-[11px] text-text-muted">
                            CT: {cls.classTeacherName || "—"}
                          </div>
                        </div>
                        <div className="mt-2 space-y-1.5">
                          {ps.map((p) => {
                            const st = STATUS_STYLES[p.status];
                            return (
                              <div
                                key={p.id}
                                className={`flex items-center gap-2 rounded-lg px-2 py-1.5 ${st.cell}`}
                              >
                                <span className="w-16 shrink-0 text-[11px] text-text-muted">
                                  P{p.periodNo} {p.start}–{p.end}
                                </span>
                                <span className="flex-1 truncate text-sm text-text-primary">
                                  {p.status === "holiday"
                                    ? "HOL"
                                    : p.status === "cancelled"
                                      ? "—"
                                      : shortName(p.facultyName) || "TBA"}
                                </span>
                                {p.hall && (
                                  <span className="shrink-0 text-[11px] text-text-muted">
                                    {p.hall}
                                  </span>
                                )}
                                <span
                                  className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] ${st.pill}`}
                                >
                                  {st.label}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {!data.departments.some((dept) =>
              dept.classes.some((cls) =>
                cls.periods.some((p) => p.day === mobileDay + 1),
              ),
            ) && (
              <p className="rounded-xl border border-border bg-bg-surface p-4 text-sm text-text-muted">
                No classes scheduled this day.
              </p>
            )}
          </div>
        </>
      )}
    </section>
  );
}

export default PrincipalWeeklyTimetable;
