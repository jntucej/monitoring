"use client";

/**
 * StudentAcademicStatusView — one student-facing screen for periods and
 * syllabus completion.
 *
 * Data comes from /api/student/academic-status, which is self-scoped. The
 * screen deliberately never renders 0% for a subject with no published units:
 * it says the syllabus is not published yet, so an empty curriculum cannot
 * masquerade as failure.
 */

import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  CircleAlert,
  Clock3,
  FileWarning,
} from "lucide-react";
import { useApiResource } from "@/hooks/useApiResource";
import type {
  AcademicSubjectDto,
  StudentAcademicStatus,
} from "@/lib/student/academic-status";

function percentLabel(subject: AcademicSubjectDto): string {
  return subject.completionPct === null
    ? "Not published"
    : `${subject.completionPct}%`;
}

function progressTone(subject: AcademicSubjectDto): string {
  if (subject.completionPct === null)
    return "bg-[var(--bg-raised)] text-text-muted";
  if (subject.completionPct >= 100) return "bg-emerald-500/15 text-emerald-300";
  if (subject.completionPct >= 50) return "bg-amber-500/15 text-amber-300";
  return "bg-rose-500/15 text-rose-300";
}

function SubjectCard({ subject }: { subject: AcademicSubjectDto }) {
  return (
    <article className="rounded-xl border border-border bg-[var(--bg-raised)] p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-text-muted">
            {subject.subjectCode} · {subject.className}
          </p>
          <h3 className="mt-1 truncate text-sm font-semibold text-text">
            {subject.subjectName}
          </h3>
        </div>
        <span
          className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${progressTone(subject)}`}
        >
          {percentLabel(subject)}
        </span>
      </div>

      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-[var(--bg-canvas)]">
        <div
          className={`h-full rounded-full ${
            subject.completionPct === null
              ? "bg-[var(--bg-raised)]"
              : subject.completionPct >= 100
                ? "bg-emerald-500"
                : subject.completionPct >= 50
                  ? "bg-amber-500"
                  : "bg-rose-500"
          }`}
          style={
            subject.completionPct === null
              ? undefined
              : { width: `${subject.completionPct}%` }
          }
        />
      </div>

      <div className="mt-3 space-y-1.5">
        {subject.units.length === 0 ? (
          <p className="flex items-start gap-2 text-xs text-text-muted">
            <FileWarning className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            No syllabus units published for this subject yet.
          </p>
        ) : (
          subject.units.map((unit) => (
            <div
              key={`${subject.classId}-${unit.unitNo}`}
              className="flex items-start gap-2 text-xs"
            >
              {unit.completed ? (
                <Check
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400"
                  aria-hidden
                />
              ) : (
                <CircleAlert
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400"
                  aria-hidden
                />
              )}
              <span
                className={unit.completed ? "text-text-muted" : "text-text"}
              >
                Unit {unit.unitNo} · {unit.title}
                {unit.materials > 0 && (
                  <span className="text-text-muted">
                    {" "}
                    · {unit.materials} resource{unit.materials === 1 ? "" : "s"}
                  </span>
                )}
              </span>
            </div>
          ))
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/60 pt-2 text-xs text-text-muted">
        <span>
          {subject.completedUnits}/{subject.totalUnits} units
        </span>
        {subject.materialsUnassigned > 0 && (
          <span>
            {subject.materialsUnassigned} unassigned resource
            {subject.materialsUnassigned === 1 ? "" : "s"}
          </span>
        )}
        {subject.nextTopic && (
          <span className="truncate">Next: {subject.nextTopic}</span>
        )}
      </div>
    </article>
  );
}

export default function StudentAcademicStatusView() {
  const { data, loading, error } = useApiResource<StudentAcademicStatus>(
    "/api/student/academic-status",
    { ttlMs: 30_000 },
  );

  if (loading && !data) {
    return (
      <div className="p-6 text-sm text-text-muted">
        Loading your academic status…
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="flex items-start gap-2 p-6 text-sm text-rose-300">
        <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        {error}
      </div>
    );
  }

  if (!data) return null;

  const today = new Date().toISOString().slice(0, 10);
  const nextDays = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });

  const periodsByDate = new Map<string, typeof data.periods>();
  for (const period of data.periods) {
    const list = periodsByDate.get(period.date) ?? [];
    list.push(period);
    periodsByDate.set(period.date, list);
  }

  const nextSubject = data.nextPeriod
    ? (data.subjects.find(
        (s) =>
          s.classId === data.nextPeriod?.classId &&
          s.subjectCode === data.nextPeriod?.subjectCode,
      ) ?? null)
    : null;

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-text">Academic Status</h1>
          <p className="mt-1 text-sm text-text-muted">
            {data.student.name ?? "Student"}
            {data.student.roll ? ` · ${data.student.roll}` : ""}
            {data.student.year ? ` · Year ${data.student.year}` : ""}
            {data.student.section ? ` · ${data.student.section}` : ""}
          </p>
        </div>
        <Link
          href="/student/materials"
          className="inline-flex items-center gap-1 text-sm text-indigo-300 hover:text-indigo-200"
        >
          Study materials <ArrowRight className="h-4 w-4" aria-hidden />
        </Link>
      </header>

      {data.notice && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
          <Clock3 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          {data.notice === "no_published_timetable"
            ? "No published timetable is available for your sections yet. Periods will appear here once the class timetable is published."
            : "The timetable feed is temporarily unavailable. Try again shortly."}
        </div>
      )}

      {data.nextPeriod && (
        <section className="rounded-xl border border-indigo-500/30 bg-indigo-500/10 p-4">
          <p className="text-xs font-medium uppercase tracking-wide text-indigo-200">
            Next up
          </p>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-text">
                {data.nextPeriod.subjectName} · {data.nextPeriod.className}
              </h2>
              <p className="mt-1 text-sm text-text-muted">
                {data.nextPeriod.start}–{data.nextPeriod.end} ·{" "}
                {data.nextPeriod.room ?? "TBA"} · {data.nextPeriod.faculty}
              </p>
              <p className="mt-1 text-xs text-text-muted">
                {data.nextPeriod.date} · Period {data.nextPeriod.periodNo}
              </p>
            </div>
            {nextSubject?.nextTopic && (
              <div className="text-sm">
                <p className="text-xs uppercase tracking-wide text-text-muted">
                  Next topic
                </p>
                <p className="text-text">{nextSubject.nextTopic}</p>
              </div>
            )}
          </div>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-text">
          <CalendarClock className="h-4 w-4 text-text-muted" aria-hidden /> This
          week
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {nextDays.map((day) => {
            const dayPeriods = periodsByDate.get(day) ?? [];
            const label = new Date(`${day}T00:00:00Z`).toLocaleDateString(
              undefined,
              {
                weekday: "short",
                day: "numeric",
                timeZone: "UTC",
              },
            );
            return (
              <div
                key={day}
                className="rounded-xl border border-border bg-[var(--bg-raised)] p-3"
              >
                <p className="text-xs font-medium text-text-muted">{label}</p>
                <div className="mt-2 space-y-1.5">
                  {dayPeriods.length === 0 ? (
                    <p className="text-xs text-text-muted">No periods</p>
                  ) : (
                    dayPeriods.map((period) => (
                      <div
                        key={`${day}-${period.periodNo}-${period.classId}`}
                        className="text-xs"
                      >
                        <span className="text-text-muted">
                          P{period.periodNo}
                        </span>{" "}
                        <span className="text-text">{period.subjectName}</span>
                        <p className="text-text-muted">
                          {period.start}–{period.end} · {period.room ?? "TBA"}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-text">
          <BookOpen className="h-4 w-4 text-text-muted" aria-hidden /> Subjects
          & syllabus
        </h2>
        {data.subjects.length === 0 ? (
          <p className="rounded-xl border border-border bg-[var(--bg-raised)] p-4 text-sm text-text-muted">
            No subjects are available for your sections yet.
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.subjects.map((subject) => (
              <SubjectCard key={subject.key} subject={subject} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
