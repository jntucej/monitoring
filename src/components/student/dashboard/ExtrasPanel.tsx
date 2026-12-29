"use client";

import {
  BookOpen,
  CalendarClock,
  GraduationCap,
  Sparkles,
  Trophy,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ActionLink,
  DashSurface,
  EmptyLine,
  Pill,
  type Tone,
} from "./DashboardSurface";
import { dayLabel, daysUntil, fmtShortDate } from "./format";
import type { DashboardData, InsightsData } from "./types";

interface ExtrasPanelProps {
  insights: InsightsData | null;
  dash: DashboardData | null;
}

function examTone(days: number | null): Tone {
  if (days == null) return "neutral";
  if (days <= 3) return "danger";
  if (days <= 10) return "warn";
  return "info";
}

export function ExtrasPanel({ insights, dash }: ExtrasPanelProps) {
  const exams = insights?.exams ?? null;
  const library = insights?.library ?? null;
  const achievements = insights?.achievements ?? null;
  const upcomingSessions = dash?.attendance.upcoming ?? [];

  const nextExam = exams?.next ?? null;
  const upcomingExams = (exams?.upcoming ?? []).slice(0, 3);
  const libraryItems = (library?.items ?? []).slice(0, 4);
  const latestAchievements = (achievements?.latest ?? []).slice(0, 3);
  const sessions = upcomingSessions.slice(0, 4);

  const hasAny =
    Boolean(nextExam) ||
    upcomingExams.length > 0 ||
    (library?.active ?? 0) > 0 ||
    latestAchievements.length > 0 ||
    sessions.length > 0;

  return (
    <DashSurface
      title="Beyond the classroom"
      subtitle="Exams, library, achievements and upcoming sessions"
      icon={Sparkles}
      action={{ href: "/student/calendar", label: "Calendar" }}
    >
      {!hasAny ? (
        <EmptyLine>
          No exams, library issues, achievements or upcoming sessions have been
          recorded for you yet.
        </EmptyLine>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <section className="min-w-0 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                <GraduationCap className="size-3.5" aria-hidden />
                Exams
              </h3>
              <ActionLink href="/student/exams">Exam centre</ActionLink>
            </div>
            {nextExam ? (
              <div className="rounded-xl border border-action-primary/20 bg-action-primary/[0.04] px-3 py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-text-primary">
                      {nextExam.label}
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-text-secondary">
                      {nextExam.subject ?? "General"} ·{" "}
                      {fmtShortDate(nextExam.date)}
                    </p>
                  </div>
                  <Pill tone={examTone(daysUntil(nextExam.date))}>
                    {dayLabel(daysUntil(nextExam.date))}
                  </Pill>
                </div>
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-border px-3 py-3 text-xs text-text-muted">
                No upcoming exam scheduled.
              </p>
            )}
            {upcomingExams.length > 1 && (
              <ul className="space-y-1">
                {upcomingExams.slice(1).map((exam) => (
                  <li
                    key={`${exam.date}-${exam.label}`}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="min-w-0 truncate text-text-secondary">
                      {exam.label}
                      {exam.subject ? ` · ${exam.subject}` : ""}
                    </span>
                    <span className="shrink-0 tabular-nums text-text-muted">
                      {fmtShortDate(exam.date)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="min-w-0 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                <BookOpen className="size-3.5" aria-hidden />
                Library
              </h3>
              <ActionLink href="/student/library">Library</ActionLink>
            </div>
            {library && (library.active > 0 || library.overdue > 0) ? (
              <>
                <div className="flex flex-wrap gap-1.5">
                  <Pill tone="info">{library.active} issued</Pill>
                  {library.overdue > 0 && (
                    <Pill tone="danger">{library.overdue} overdue</Pill>
                  )}
                </div>
                {libraryItems.length > 0 && (
                  <ul className="space-y-1">
                    {libraryItems.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-[11px]"
                      >
                        <span className="min-w-0 truncate font-medium text-text-primary">
                          {item.title}
                        </span>
                        <span
                          className={cn(
                            "shrink-0 tabular-nums",
                            item.dueAt &&
                              daysUntil(item.dueAt) != null &&
                              (daysUntil(item.dueAt) ?? 0) < 0
                              ? "font-semibold text-action-danger"
                              : "text-text-muted",
                          )}
                        >
                          {item.dueAt
                            ? `due ${fmtShortDate(item.dueAt)}`
                            : item.status}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : (
              <p className="rounded-xl border border-dashed border-border px-3 py-3 text-xs text-text-muted">
                No books currently issued.
              </p>
            )}
          </section>

          <section className="min-w-0 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                <Trophy className="size-3.5" aria-hidden />
                Achievements
              </h3>
              <ActionLink href="/student/achievements">All badges</ActionLink>
            </div>
            {achievements && achievements.count > 0 ? (
              <>
                <p className="text-xs text-text-secondary">
                  {achievements.count} achievement
                  {achievements.count === 1 ? "" : "s"} earned
                </p>
                <ul className="space-y-1">
                  {latestAchievements.map((achievement) => (
                    <li
                      key={`${achievement.code}-${achievement.earnedAt}`}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-[11px]"
                    >
                      <span className="min-w-0 truncate font-medium text-text-primary">
                        {achievement.title}
                      </span>
                      <span className="shrink-0 text-text-muted">
                        {fmtShortDate(achievement.earnedAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="rounded-xl border border-dashed border-border px-3 py-3 text-xs text-text-muted">
                No achievements unlocked yet.
              </p>
            )}
          </section>

          <section className="min-w-0 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                <CalendarClock className="size-3.5" aria-hidden />
                Upcoming sessions
              </h3>
              <ActionLink href="/student/attendance">Attendance</ActionLink>
            </div>
            {sessions.length > 0 ? (
              <ul className="space-y-1">
                {sessions.map((session, index) => (
                  <li
                    key={`${session.date}-${session.subject}-${index}`}
                    className="flex items-start justify-between gap-2 rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-text-primary">
                        {session.subject}
                      </p>
                      <p className="truncate text-text-muted">
                        {session.faculty}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="tabular-nums text-text-secondary">
                        {fmtShortDate(session.date)}
                      </p>
                      <p className="text-text-muted">
                        {session.timeIn ?? "—"}–{session.timeOut ?? "—"}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-xl border border-dashed border-border px-3 py-3 text-xs text-text-muted">
                No upcoming attendance sessions logged.
              </p>
            )}
          </section>
        </div>
      )}
    </DashSurface>
  );
}

export default ExtrasPanel;
