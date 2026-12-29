"use client";

import { Award, BookOpenCheck, GraduationCap } from "lucide-react";
import { AnimatedNumber } from "./AnimatedNumber";
import { ExamTypeChart, TermTrendChart } from "./ChartSlots";
import {
  DashSurface,
  EmptyLine,
  MiniProgress,
  Pill,
  TrendPill,
  type Tone,
} from "./DashboardSurface";
import { fmtShortDate } from "./format";
import type { InsightsData } from "./types";

interface MarksPanelProps {
  insights: InsightsData | null;
}

function toneForScore(score: number): Tone {
  if (score >= 75) return "ok";
  if (score >= 50) return "warn";
  return "danger";
}

export function MarksPanel({ insights }: MarksPanelProps) {
  const marks = insights?.marks ?? null;
  const subjects = marks?.subjects ?? [];
  const hasMarks = Boolean(
    marks && marks.publishedCount > 0 && subjects.length > 0,
  );

  return (
    <DashSurface
      title="Academic performance"
      subtitle={
        hasMarks
          ? `${marks?.publishedCount} published assessments · ${subjects.length} subjects`
          : "Published marks, assessment mix and term progression"
      }
      icon={GraduationCap}
      action={{ href: "/student/marks", label: "Marks register" }}
    >
      {!hasMarks ? (
        <EmptyLine>
          No marks have been published yet. Subject averages, assessment mix and
          term trends will populate as faculty publish results.
        </EmptyLine>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-text-muted">
                Overall average
              </p>
              <p
                className="mt-1 text-3xl font-bold tracking-tight tabular-nums text-text-primary"
                aria-live="polite"
              >
                {marks?.overallPct != null ? (
                  <AnimatedNumber
                    value={marks.overallPct}
                    decimals={1}
                    suffix="%"
                  />
                ) : (
                  "—"
                )}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {marks?.bestSubject && (
                <div className="rounded-xl border border-action-success/25 bg-action-success/5 px-3 py-2">
                  <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-action-success">
                    <Award className="size-3" aria-hidden />
                    Strongest
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-text-primary">
                    {marks.bestSubject.code} ·{" "}
                    {marks.bestSubject.averagePct.toFixed(1)}%
                  </p>
                </div>
              )}
              {marks?.weakestSubject &&
                marks.weakestSubject.code !== marks.bestSubject?.code && (
                  <div className="rounded-xl border border-action-warning/25 bg-action-warning/5 px-3 py-2">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-action-warning">
                      Needs focus
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-text-primary">
                      {marks.weakestSubject.code} ·{" "}
                      {marks.weakestSubject.averagePct.toFixed(1)}%
                    </p>
                  </div>
                )}
            </div>
          </div>

          <div className="grid gap-5 xl:grid-cols-[1.15fr_1fr]">
            <div className="min-w-0 space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                <BookOpenCheck className="size-3.5" aria-hidden />
                Subject averages
              </h3>
              <ul className="space-y-2.5">
                {subjects.slice(0, 7).map((subject) => {
                  const tone = toneForScore(subject.averagePct);
                  return (
                    <li
                      key={subject.code}
                      className="rounded-xl border border-border bg-bg-surface px-3 py-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2">
                          <span className="rounded-md bg-bg-elevated px-1.5 py-0.5 font-mono text-[11px] font-semibold text-text-secondary">
                            {subject.code}
                          </span>
                          <span className="truncate text-[11px] text-text-muted">
                            {subject.assessments} assessment
                            {subject.assessments === 1 ? "" : "s"}
                            {subject.latestPublishedAt
                              ? ` · ${fmtShortDate(subject.latestPublishedAt)}`
                              : ""}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <TrendPill trend={subject.trend} />
                          <span className="w-12 text-right text-sm font-bold tabular-nums text-text-primary">
                            {subject.averagePct.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                      <MiniProgress
                        pct={subject.averagePct}
                        tone={tone}
                        className="mt-2"
                      />
                    </li>
                  );
                })}
              </ul>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <Pill tone="ok">≥ 75 strong</Pill>
                <Pill tone="warn">50–74 watch</Pill>
                <Pill tone="danger">below 50</Pill>
              </div>
            </div>

            <div className="min-w-0 space-y-4">
              <div>
                <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                  Assessment mix
                </h3>
                <ExamTypeChart byExamType={marks?.byExamType ?? []} />
              </div>
              <div>
                <h3 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                  Term progression
                </h3>
                <TermTrendChart terms={marks?.terms ?? []} />
              </div>
            </div>
          </div>
        </div>
      )}
    </DashSurface>
  );
}

export default MarksPanel;
