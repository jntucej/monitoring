"use client";

import React, { useEffect, useMemo, useState } from "react";
import { X, Users, CalendarDays } from "lucide-react";
import { displayId, cn } from "@/lib/utils";
import { facultyButtonClass } from "@/components/faculty/shared/FacultyUI";

export interface ScheduleSessionSlot {
  id: string;
  subjectName: string;
  subjectCode?: string;
  section?: string;
  roomNumber?: string;
  startTime: string; // "09:00" or ISO
  endTime: string;   // "10:00"
  dayOfWeek?: number; // 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat, 7=Sun
  facultyName?: string;
  attendanceMarked?: boolean;
  statusTone?: "purple" | "sky" | "indigo" | "rose" | "amber" | "emerald";
  studentCount?: number;
}

export interface StudentAnalyticsItem {
  id: string;
  name: string;
  roll?: string;
  uniqueId?: string;
  attendanceRate: number;
  presentCount: number;
  absentCount: number;
  delayedCount: number;
  assignmentsCompleted?: number;
  assignmentsTotal?: number;
}

interface WeeklyScheduleGridProps {
  sessions: ScheduleSessionSlot[];
  studentAnalytics?: StudentAnalyticsItem[];
  onInspectSession?: (session: ScheduleSessionSlot) => void;
  onInspectStudent?: (student: StudentAnalyticsItem) => void;
  title?: string;
  dateRangeLabel?: string;
}

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7].map((day) => {
  const short = new Date(2024, 0, day).toLocaleDateString("en", { weekday: "short" });
  return { day, label: short, short: `${day} · ${short}` };
});

const TIME_BLOCKS = ["07:00", "08:00", "09:00", "10:00", "11:00", "12:00", "14:00", "15:00"];

function slotToneClass(s: ScheduleSessionSlot): string {
  if (s.statusTone === "emerald" || s.attendanceMarked) {
    return "border-action-success/30 bg-action-success/10 text-action-success hover:bg-action-success/15";
  }
  if (s.statusTone === "rose") {
    return "border-action-danger/30 bg-action-danger/10 text-action-danger hover:bg-action-danger/15";
  }
  if (s.statusTone === "amber") {
    return "border-action-warning/30 bg-action-warning/10 text-action-warning hover:bg-action-warning/15";
  }
  if (s.statusTone === "sky" || s.statusTone === "indigo") {
    return "border-action-info/30 bg-action-info/10 text-action-info hover:bg-action-info/15";
  }
  return "border-action-primary/25 bg-action-primary/10 text-action-primary hover:bg-action-primary/15";
}

export function WeeklyScheduleGrid({
  sessions,
  studentAnalytics = [],
  onInspectSession,
  onInspectStudent,
  title = "Weekly Timetable",
  dateRangeLabel = "Class Schedule",
}: WeeklyScheduleGridProps) {
  const [selectedSubject, setSelectedSubject] = useState<string>("All");
  const [isAnalyticsModalOpen, setIsAnalyticsModalOpen] = useState(false);
  const [analyticsSearch, setAnalyticsSearch] = useState("");

  const todayDay = new Date().getDay() === 0 ? 7 : new Date().getDay();

  const subjects = useMemo(
    () => ["All", ...Array.from(new Set(sessions.map((s) => s.subjectName).filter(Boolean)))],
    [sessions],
  );

  const filteredSessions = useMemo(
    () =>
      sessions.filter((s) => {
        if (selectedSubject === "All") return true;
        return s.subjectName === selectedSubject;
      }),
    [sessions, selectedSubject],
  );

  const filteredStudents = useMemo(
    () =>
      studentAnalytics.filter((st) => {
        if (!analyticsSearch) return true;
        const q = analyticsSearch.toLowerCase();
        const roll = st.roll || st.uniqueId || "";
        return st.name.toLowerCase().includes(q) || roll.toLowerCase().includes(q);
      }),
    [studentAnalytics, analyticsSearch],
  );

  const sessionsForSlot = (dayNum: number, timeStr: string) => {
    const slotHour = parseInt(timeStr.split(":")[0], 10);
    return filteredSessions.filter((s) => {
      if (s.dayOfWeek !== undefined && s.dayOfWeek !== dayNum) return false;
      if (s.startTime) {
        const h = parseInt(s.startTime.split(":")[0], 10);
        return h === slotHour;
      }
      return false;
    });
  };

  const sessionsByDay = useMemo(() => {
    return WEEKDAYS.map((w) => ({
      ...w,
      sessions: filteredSessions
        .filter((s) => s.dayOfWeek === w.day)
        .slice()
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    }));
  }, [filteredSessions]);

  useEffect(() => {
    if (!isAnalyticsModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsAnalyticsModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isAnalyticsModalOpen]);

  return (
    <div className="surface-card min-w-0 space-y-5 bg-bg-surface p-4 sm:p-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-border bg-bg-elevated text-action-primary">
              <CalendarDays className="size-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-bold tracking-tight text-text-primary">{title}</h2>
              <p className="text-xs font-medium text-text-muted">{dateRangeLabel}</p>
            </div>
          </div>

          {studentAnalytics.length > 0 && (
            <button
              type="button"
              onClick={() => setIsAnalyticsModalOpen(true)}
              className={facultyButtonClass("secondary", "md", "shrink-0 self-start")}
            >
              <Users className="size-4" aria-hidden="true" />
              Student Analytics ({studentAnalytics.length})
            </button>
          )}
        </div>

        {/* Subject pills — visible on every breakpoint */}
        {subjects.length > 1 && (
          <div
            className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            role="group"
            aria-label="Filter timetable by subject"
          >
            {subjects.slice(0, 8).map((subj) => {
              const active = selectedSubject === subj;
              return (
                <button
                  key={subj}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedSubject(subj)}
                  className={cn(
                    "inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                    active
                      ? "border-action-primary bg-action-primary text-white"
                      : "border-border bg-bg-surface text-text-secondary hover:bg-bg-elevated hover:text-text-primary",
                  )}
                >
                  {active && <span aria-hidden="true">●</span>}
                  {subj}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Mobile: stacked day agenda */}
      <div className="space-y-3 md:hidden">
        {sessionsByDay.map((day) => (
          <div
            key={day.day}
            className={cn(
              "rounded-xl border p-3",
              day.day === todayDay
                ? "border-action-primary/40 bg-bg-elevated"
                : "border-border bg-bg-surface",
            )}
          >
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-text-primary">
                {day.label}
              </span>
              {day.day === todayDay && (
                <span className="rounded-full bg-action-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                  Today
                </span>
              )}
            </div>
            {day.sessions.length === 0 ? (
              <p className="text-xs text-text-muted">No classes.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {day.sessions.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => onInspectSession?.(s)}
                      className={cn(
                        "min-h-11 w-full rounded-lg border p-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                        slotToneClass(s),
                      )}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-semibold">{s.subjectName}</span>
                        {s.attendanceMarked && (
                          <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide">
                            Marked
                          </span>
                        )}
                      </span>
                      <span className="mt-0.5 block font-mono text-[11px] opacity-80">
                        {s.startTime}–{s.endTime}
                        {s.roomNumber ? ` · Rm ${s.roomNumber}` : ""}
                        {s.section ? ` · Sec ${s.section}` : s.facultyName ? ` · ${s.facultyName}` : ""}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>

      {/* Desktop: weekly grid */}
      <div className="hidden overflow-x-auto rounded-xl border border-border md:block">
        <div className="grid min-w-[760px] grid-cols-8 border-b border-border bg-bg-elevated text-xs font-semibold text-text-secondary">
          <div className="p-3 text-center">Time</div>
          {WEEKDAYS.map((w) => (
            <div
              key={w.day}
              className={cn(
                "border-l border-border p-3 text-center",
                w.day === todayDay && "bg-action-primary text-white font-bold",
              )}
            >
              {w.short}
            </div>
          ))}
        </div>

        <div className="divide-y divide-border bg-bg-surface text-xs">
          {TIME_BLOCKS.map((timeStr) => (
            <div key={timeStr} className="grid min-h-[76px] grid-cols-8">
              <div className="flex select-none items-center justify-center p-3 text-center font-mono text-[11px] text-text-muted">
                {timeStr}
              </div>
              {WEEKDAYS.map((w) => {
                const slots = sessionsForSlot(w.day, timeStr);
                return (
                  <div
                    key={w.day}
                    className="flex min-h-[76px] flex-col justify-center gap-1.5 border-l border-border p-1.5"
                  >
                    {slots.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => onInspectSession?.(s)}
                        className={cn(
                          "w-full rounded-lg border p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                          slotToneClass(s),
                        )}
                      >
                        <div className="line-clamp-1 text-xs font-semibold leading-snug">
                          {s.subjectName}
                        </div>
                        <div className="mt-0.5 font-mono text-[10px] opacity-80">
                          {s.startTime}–{s.endTime}
                          {s.roomNumber ? ` · Rm ${s.roomNumber}` : ""}
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px]">
                          <span className="max-w-[80px] truncate">
                            {s.section ? `Sec ${s.section}` : s.facultyName || "Class"}
                          </span>
                          {s.attendanceMarked && (
                            <span className="text-[9px] font-bold uppercase tracking-wide">
                              Marked
                            </span>
                          )}
                        </div>
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Student Analytics Modal */}
      {isAnalyticsModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-xs"
          role="presentation"
          onClick={() => setIsAnalyticsModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="weekly-analytics-title"
            className="surface-card flex max-h-[85vh] w-full max-w-lg flex-col border border-border bg-bg-surface p-4 shadow-2xl sm:p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3
                  id="weekly-analytics-title"
                  className="text-base font-bold text-text-primary"
                >
                  Student &amp; Subject Analytics
                </h3>
                <p className="mt-0.5 text-xs text-text-muted">
                  Review student attendance records, punctuality rates, and academic progress.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAnalyticsModalOpen(false)}
                aria-label="Close student analytics"
                className="flex size-11 shrink-0 items-center justify-center rounded-lg border border-border bg-bg-surface text-text-secondary transition-colors hover:bg-bg-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <div className="my-3">
              <input
                type="search"
                placeholder="Search student name or roll..."
                aria-label="Search students"
                value={analyticsSearch}
                onChange={(e) => setAnalyticsSearch(e.target.value)}
                className="min-h-11 w-full rounded-lg border border-border bg-bg-surface px-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:outline-none focus:ring-2 focus:ring-focus-ring"
              />
            </div>

            <div className="flex-1 space-y-2 overflow-y-auto pr-1">
              {filteredStudents.length === 0 ? (
                <div className="p-8 text-center text-xs text-text-muted">
                  No students matching search criteria.
                </div>
              ) : (
                filteredStudents.map((st) => {
                  const rollLabel = st.roll || st.uniqueId || displayId(st.id, "Student");
                  return (
                    <div
                      key={st.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-border bg-bg-elevated p-3 transition-colors hover:border-border-strong"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-action-primary/10 text-xs font-bold text-action-primary">
                          {st.name.slice(0, 2).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-text-primary">
                            {st.name}
                          </div>
                          <div className="font-mono text-[11px] text-text-muted">{rollLabel}</div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-3">
                        <div className="text-right">
                          <div className="text-xs font-bold tabular-nums text-text-primary">
                            {st.attendanceRate}%
                          </div>
                          <div className="text-[10px] text-text-muted">
                            {st.presentCount}P / {st.absentCount}A
                          </div>
                        </div>
                        {onInspectStudent && (
                          <button
                            type="button"
                            onClick={() => {
                              onInspectStudent(st);
                              setIsAnalyticsModalOpen(false);
                            }}
                            className={facultyButtonClass("primary", "sm", "min-h-9")}
                          >
                            Inspect
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="mt-3 flex justify-end border-t border-border pt-3">
              <button
                type="button"
                onClick={() => setIsAnalyticsModalOpen(false)}
                className={facultyButtonClass("secondary", "md")}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
