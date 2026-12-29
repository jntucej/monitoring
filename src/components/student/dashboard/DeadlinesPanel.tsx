"use client";

import { useMemo } from "react";
import Link from "next/link";
import {
  BookOpen,
  CalendarClock,
  FileText,
  GraduationCap,
  Ticket,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { DashSurface, EmptyLine, Pill, type Tone } from "./DashboardSurface";
import { dayLabel, fmtDate, humanize } from "./format";
import type { InsightsData } from "./types";

interface DeadlinesPanelProps {
  insights: InsightsData | null;
}

const KIND_ICON: Record<string, LucideIcon> = {
  assignment: FileText,
  fee: Wallet,
  exam: GraduationCap,
  pass: Ticket,
  library: BookOpen,
};

function isOverdue(status: string, daysLeft: number | null): boolean {
  if (status === "Submitted" || status === "Graded" || status === "Paid")
    return false;
  return daysLeft != null && daysLeft < 0;
}

function toneForItem(
  priority: "high" | "medium" | "low",
  overdue: boolean,
): Tone {
  if (overdue) return "danger";
  if (priority === "high") return "danger";
  if (priority === "medium") return "warn";
  return "info";
}

export function DeadlinesPanel({ insights }: DeadlinesPanelProps) {
  const deadlines = insights?.deadlines ?? [];

  const summary = useMemo(() => {
    const overdue = deadlines.filter((d) =>
      isOverdue(d.status, d.daysLeft),
    ).length;
    const urgent = deadlines.filter(
      (d) =>
        !isOverdue(d.status, d.daysLeft) &&
        d.daysLeft != null &&
        d.daysLeft <= 3 &&
        d.status !== "Submitted" &&
        d.status !== "Graded",
    ).length;
    return { overdue, urgent };
  }, [deadlines]);

  return (
    <DashSurface
      title="Deadline radar"
      subtitle={
        deadlines.length > 0
          ? `${summary.overdue} overdue · ${summary.urgent} due within 3 days`
          : "Assignments, fees, exams, passes and library returns"
      }
      icon={CalendarClock}
      action={{ href: "/student/assignments", label: "Assignments" }}
    >
      {deadlines.length === 0 ? (
        <EmptyLine>
          Nothing is due in the next 30 days. Assignments, fee due dates, exams,
          gate pass windows and library returns will appear here as they are
          scheduled.
        </EmptyLine>
      ) : (
        <ul className="space-y-2">
          {deadlines.slice(0, 8).map((item) => {
            const Icon = KIND_ICON[item.kind] ?? CalendarClock;
            const done =
              item.status === "Submitted" || item.status === "Graded";
            const overdue = isOverdue(item.status, item.daysLeft);
            const tone = done ? "ok" : toneForItem(item.priority, overdue);
            return (
              <li key={item.id}>
                <Link
                  href={item.href}
                  className={cn(
                    "group flex items-start gap-3 rounded-xl border bg-bg-surface p-2.5 transition-colors hover:border-action-primary/35 hover:bg-bg-elevated/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
                    overdue
                      ? "border-action-danger/35 bg-action-danger/[0.03]"
                      : "border-border",
                    done && "opacity-65",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border",
                      tone === "danger"
                        ? "border-action-danger/20 bg-action-danger/10 text-action-danger"
                        : tone === "warn"
                          ? "border-action-warning/20 bg-action-warning/10 text-action-warning"
                          : "border-action-info/20 bg-action-info/10 text-action-info",
                    )}
                  >
                    <Icon className="size-4" aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-semibold text-text-primary group-hover:text-action-primary">
                        {item.title}
                      </p>
                      <Pill tone={tone}>
                        {done ? humanize(item.status) : dayLabel(item.daysLeft)}
                      </Pill>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-text-secondary">
                      {item.detail}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10px] text-text-muted">
                      <span>{humanize(item.kind)}</span>
                      <span aria-hidden>·</span>
                      <span>{fmtDate(item.dueAt)}</span>
                      <span aria-hidden>·</span>
                      <span>{item.status}</span>
                    </p>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </DashSurface>
  );
}

export default DeadlinesPanel;
