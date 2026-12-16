"use client";

import {
  DoorOpen,
  Home,
  Moon,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DashSurface,
  EmptyLine,
  MiniProgress,
  Pill,
  TrendPill,
  type Tone,
} from "./DashboardSurface";
import { clampPct, humanize } from "./format";
import type { DashboardData } from "./types";

interface LivingPanelProps {
  dash: DashboardData | null;
  persona: "hosteller" | "day_scholar";
}

function curfewTone(score: number): Tone {
  if (score >= 85) return "ok";
  if (score >= 65) return "warn";
  return "danger";
}

export function LivingPanel({ dash, persona }: LivingPanelProps) {
  if (!dash) {
    return (
      <DashSurface
        title="Campus living"
        subtitle="Curfew, movement and leave exposure"
        icon={Moon}
        action={{ href: "/student/history", label: "Gate history" }}
      >
        <EmptyLine>
          Live gate, curfew and hostel movement data is not available right now.
          Retry from the dashboard header to refresh this panel.
        </EmptyLine>
      </DashSurface>
    );
  }

  const curfew = dash.curfew;
  const monthly = dash.monthly;
  const leave = dash.attendance.activeLeave;
  const condonation = dash.attendance.condonation;

  const movementRows = [
    { label: "Daily outings", value: monthly.daily, tone: "info" as const },
    { label: "Home visits", value: monthly.home, tone: "ok" as const },
    { label: "Day passes", value: monthly.daypass, tone: "warn" as const },
    { label: "Night outs", value: monthly.night, tone: "danger" as const },
  ];
  const maxMovement = Math.max(1, ...movementRows.map((row) => row.value));
  const hasMovement =
    monthly.total > 0 ||
    monthly.daily > 0 ||
    monthly.home > 0 ||
    monthly.daypass > 0 ||
    monthly.night > 0;
  const hasAny =
    persona === "hosteller" ||
    hasMovement ||
    Boolean(leave) ||
    Boolean(condonation);

  return (
    <DashSurface
      title="Campus living"
      subtitle={
        persona === "hosteller"
          ? "Curfew compliance, movement and leave exposure"
          : "Gate movement, leave and condonation exposure"
      }
      icon={Moon}
      action={{ href: "/student/history", label: "Gate history" }}
    >
      {!hasAny ? (
        <EmptyLine>
          No campus movement or hostel records are available yet.
        </EmptyLine>
      ) : (
        <div className="space-y-5">
          {persona === "hosteller" && (
            <div className="rounded-xl border border-border bg-bg-elevated/35 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                  <ShieldCheck className="size-3.5" aria-hidden />
                  Curfew compliance
                </h3>
                <TrendPill trend={curfew.trend} />
              </div>
              <div className="mt-2 flex items-end gap-2">
                <span
                  className="text-2xl font-bold tabular-nums text-text-primary"
                  aria-live="polite"
                >
                  {Math.round(clampPct(curfew.today.score))}%
                </span>
                <Pill
                  tone={curfewTone(clampPct(curfew.today.score))}
                  className="mb-1"
                >
                  Today's score
                </Pill>
              </div>
              <MiniProgress
                pct={curfew.today.score}
                tone={curfewTone(clampPct(curfew.today.score))}
                className="mt-2"
              />
              <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { label: "On time", value: curfew.today.onTime },
                  { label: "Late", value: curfew.today.late },
                  { label: "Violations", value: curfew.today.violations },
                  { label: "30d late", value: curfew.thirtyDayLate },
                ].map((cell) => (
                  <div
                    key={cell.label}
                    className="rounded-lg border border-border bg-bg-surface px-2.5 py-1.5"
                  >
                    <dt className="text-[10px] font-medium uppercase tracking-wide text-text-muted">
                      {cell.label}
                    </dt>
                    <dd className="mt-0.5 text-sm font-bold tabular-nums text-text-primary">
                      {cell.value}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-[10px] text-text-muted">
                30-day average score {curfew.thirtyDayAvg.toFixed(1)}%
              </p>
            </div>
          )}

          {hasMovement && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                  <DoorOpen className="size-3.5" aria-hidden />
                  Movement this month
                </h3>
                <span className="text-[10px] text-text-muted">
                  {monthly.yearMonth} · {monthly.total} outings
                </span>
              </div>
              <ul className="space-y-2">
                {movementRows.map((row) => (
                  <li key={row.label}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-text-secondary">{row.label}</span>
                      <span className="font-semibold tabular-nums text-text-primary">
                        {row.value}
                      </span>
                    </div>
                    <MiniProgress
                      pct={(row.value / maxMovement) * 100}
                      tone={row.tone}
                      className="mt-1"
                    />
                  </li>
                ))}
              </ul>
              <p className="text-[10px] text-text-muted">
                {Math.round(monthly.minutesOut)} minutes recorded outside campus
                this month.
              </p>
            </div>
          )}

          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-bg-surface px-3 py-2.5">
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                <Home className="size-3.5" aria-hidden />
                Active leave
              </h3>
              {leave && leave.count > 0 ? (
                <>
                  <p className="mt-1 text-sm font-bold text-text-primary">
                    {leave.count} pending request{leave.count === 1 ? "" : "s"}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {Object.entries(leave.statuses).map(([status, count]) => (
                      <Pill
                        key={status}
                        tone={
                          status.includes("APPROVED")
                            ? "ok"
                            : status.includes("REJECT")
                              ? "danger"
                              : "warn"
                        }
                      >
                        {humanize(status)} · {count}
                      </Pill>
                    ))}
                  </div>
                </>
              ) : (
                <p className="mt-1 text-xs text-text-muted">
                  No pending hostel leave requests.
                </p>
              )}
            </div>

            <div className="rounded-xl border border-border bg-bg-surface px-3 py-2.5">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-text-muted">
                Condonation
              </h3>
              {condonation ? (
                <div className="mt-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Pill
                      tone={
                        condonation.status === "APPROVED"
                          ? "ok"
                          : condonation.status === "REJECTED"
                            ? "danger"
                            : "warn"
                      }
                    >
                      {humanize(condonation.status)}
                    </Pill>
                    <span className="text-xs font-semibold tabular-nums text-text-primary">
                      {condonation.submittedPct}% submitted
                    </span>
                  </div>
                  <p className="text-[11px] text-text-secondary">
                    {humanize(condonation.grounds)}
                  </p>
                </div>
              ) : (
                <p className="mt-1 text-xs text-text-muted">
                  No condonation filed for this term.
                </p>
              )}
            </div>
          </div>

          {dash.attendance.lastMonthPct != null && (
            <p
              className={cn(
                "rounded-lg border px-3 py-2 text-[11px]",
                dash.attendance.delta != null && dash.attendance.delta < 0
                  ? "border-action-warning/25 bg-action-warning/5 text-text-secondary"
                  : "border-border bg-bg-elevated/30 text-text-secondary",
              )}
            >
              Attendance last month was {dash.attendance.lastMonthPct}%
              {dash.attendance.delta != null
                ? ` · ${dash.attendance.delta >= 0 ? "+" : ""}${dash.attendance.delta} pts change`
                : ""}
            </p>
          )}
        </div>
      )}
    </DashSurface>
  );
}

export default LivingPanel;
