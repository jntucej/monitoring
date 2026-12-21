"use client";

import { AlertTriangle, CalendarDays, CheckCircle2, Clock3, Layers, Users } from "lucide-react";
import type { WorkloadDiff } from "@/lib/kernel/timetable-governance";
import type { AllocationView, EntryView, LintDiagnostic, TemplateView } from "./types";
import { countByStatus, lintCounts, nonBreakSlots } from "./timetable-model";

function KpiCard({
  label,
  value,
  sub,
  tone,
  icon,
}: {
  label: string;
  value: string;
  sub: string;
  tone: "neutral" | "ok" | "warn" | "danger";
  icon: React.ReactNode;
}) {
  const toneClass =
    tone === "ok"
      ? "border-action-success/30 bg-action-success/5"
      : tone === "warn"
        ? "border-action-warning/30 bg-action-warning/5"
        : tone === "danger"
          ? "border-action-danger/30 bg-action-danger/5"
          : "border-border bg-bg-surface";
  return (
    <div className={`rounded-xl border p-3 ${toneClass}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">{label}</span>
        <span className="text-text-muted">{icon}</span>
      </div>
      <div className="mt-1.5 text-lg font-bold leading-tight text-text-primary">{value}</div>
      <div className="mt-0.5 text-[11px] text-text-muted">{sub}</div>
    </div>
  );
}

/**
 * KpiCards — role-scoped KPI strip + per-faculty load strip. All numbers are
 * derived from the live catalog (allocations, entries, lint, template slots)
 * and the governance kernel's `computeWorkloadDiff`. Clicking a faculty chip
 * toggles the weekly-grid highlight filter.
 */
export function KpiCards({
  template,
  allocations,
  entries,
  lint,
  workload,
  facultyNames,
  highlightFacultyId,
  onHighlight,
}: {
  template: TemplateView | null;
  allocations: AllocationView[];
  entries: EntryView[];
  lint: LintDiagnostic[];
  workload: WorkloadDiff;
  facultyNames: Map<string, string>;
  highlightFacultyId: string | null;
  onHighlight: (facultyId: string | null) => void;
}) {
  const { published, draft, other } = countByStatus(entries);
  const { errors, warnings } = lintCounts(lint);
  const periodCount = nonBreakSlots(template?.slots ?? []).length;
  const dayCount = template?.workingDays.length ?? 0;
  const breakSlots = (template?.slots ?? []).filter((s) => s.isBreak);
  const totals = workload.totals;

  const workloadTone: "ok" | "warn" | "danger" =
    totals.delta === 0 ? "ok" : totals.deficit_allocations > 0 ? "warn" : "danger";
  const deltaLabel =
    totals.delta === 0
      ? "balanced"
      : totals.delta > 0
        ? `+${totals.delta} surplus`
        : `${totals.delta} deficit`;

  return (
    <div className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Weekly slots"
          value={String(entries.length)}
          sub={`${published} published · ${draft} draft${other ? ` · ${other} other` : ""}`}
          tone="neutral"
          icon={<CalendarDays className="size-4" aria-hidden />}
        />
        <KpiCard
          label="Subjects allocated"
          value={String(allocations.length)}
          sub={
            template
              ? `${dayCount} working day${dayCount === 1 ? "" : "s"} × ${periodCount} period${periodCount === 1 ? "" : "s"}`
              : "No template loaded"
          }
          tone="neutral"
          icon={<Layers className="size-4" aria-hidden />}
        />
        <KpiCard
          label="Workload"
          value={`${totals.scheduled_periods} / ${totals.target_periods}`}
          sub={`scheduled vs target periods · ${deltaLabel}`}
          tone={workloadTone}
          icon={<Clock3 className="size-4" aria-hidden />}
        />
        <KpiCard
          label="Kernel linter"
          value={errors === 0 ? (warnings === 0 ? "Clean" : `${warnings} warning${warnings === 1 ? "" : "s"}`) : `${errors} error${errors === 1 ? "" : "s"}`}
          sub={
            errors > 0
              ? "Publish blocked until errors are cleared"
              : warnings > 0
                ? "Publishable with workload warnings"
                : "Publish-ready"
          }
          tone={errors > 0 ? "danger" : warnings > 0 ? "warn" : "ok"}
          icon={
            errors > 0 ? (
              <AlertTriangle className="size-4" aria-hidden />
            ) : (
              <CheckCircle2 className="size-4" aria-hidden />
            )
          }
        />
      </div>

      {breakSlots.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-2 text-[11px] text-text-muted">
          <span className="font-semibold text-text-secondary">Template break boundary:</span>
          {breakSlots.map((slot) => (
            <span
              key={slot.period}
              className="rounded-md border border-border bg-bg-elevated px-1.5 py-0.5 font-medium text-text-primary"
            >
              P{slot.period} {slot.label ? `· ${slot.label}` : "Break"}
            </span>
          ))}
          <span className="ml-auto">Multi-period spans cannot cross these slots.</span>
        </div>
      )}

      {workload.per_faculty.length > 0 && (
        <div className="rounded-xl border border-border bg-bg-surface p-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-text-primary">
            <Users className="size-3.5 text-text-muted" aria-hidden />
            Faculty load
            <span className="font-normal text-text-muted">
              · {workload.per_faculty.length} faculty · click to highlight in grid
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {workload.per_faculty.map((row) => {
              const active = highlightFacultyId === row.faculty_id;
              const name = facultyNames.get(row.faculty_id) ?? row.faculty_id.slice(0, 8);
              return (
                <button
                  key={row.faculty_id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onHighlight(active ? null : row.faculty_id)}
                  className={
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors " +
                    (active
                      ? "border-action-primary bg-action-primary/10 text-action-primary"
                      : "border-border bg-bg-elevated text-text-primary hover:border-action-primary/40")
                  }
                >
                  <span className="max-w-[140px] truncate font-semibold">{name}</span>
                  <span className="rounded bg-bg-surface px-1 text-[10px] font-bold tabular-nums">
                    {row.scheduled_periods}p
                  </span>
                  <span className="text-[10px] text-text-muted">
                    {row.allocations} subj
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
