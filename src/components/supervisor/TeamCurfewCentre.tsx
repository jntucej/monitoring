"use client";

/**
 * Part 11 (Phase 11) — `/supervisor/team/curfew` real data view.
 *
 * Replaces the placeholder "accounted inside campus" team-roster proxy with
 * genuine curfew data: per-student daily score (on-time vs late returns,
 * violations) from `student_curfew_scores` + tonight's live campus occupancy
 * from `campus_occupancy`. Filters: low-score first, late-only, violation-only.
 */

import { useMemo, useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { Moon, AlarmClock, ShieldOff, Users } from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { KpiStat } from "@/components/supervisor/ShiftOpsPrimitives";

interface CurfewResponse {
  data: {
    date: string;
    scores: Array<{
      student_user_id: string;
      name: string;
      department: string | null;
      score: number;
      on_time_returns: number;
      late_returns: number;
      violations: number;
    }>;
    occupancy: Array<{
      student_user_id: string;
      name: string;
      current_status: string;
      first_in: string | null;
      last_out: string | null;
    }>;
    summary: {
      totalScored: number;
      lateReturns: number;
      violations: number;
      activeStudents: number;
    };
  };
}

export function TeamCurfewCentre() {
  const [tab, setTab] = useState<"scores" | "tonight">("scores");
  const [filter, setFilter] = useState<"all" | "late" | "violation" | "low">("all");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));

  const { data, loading } = useApiResource<CurfewResponse>(
    `/api/supervisor/curfew?date=${date}`,
    { ttlMs: 60_000 }
  );

  const d = data?.data;

  const filtered = useMemo(() => {
    const all = d?.scores ?? [];
    return all.filter((s) => {
      if (filter === "late") return s.late_returns > 0;
      if (filter === "violation") return s.violations > 0;
      if (filter === "low") return s.score < 80;
      return true;
    });
  }, [d, filter]);

  const onCampus = useMemo(
    () => (d?.occupancy ?? []).filter((o) => o.current_status === "IN"),
    [d]
  );

  if (!d && loading) return <ListSkeleton rows={6} />;

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold text-text-primary">Curfew Oversight</h1>
        <p className="text-xs text-text-muted">
          Daily curfew scores + live overnight campus presence. Data from
          <code className="mx-1 rounded bg-bg-elevated px-1 text-[10px]">student_curfew_scores</code>
          and
          <code className="mx-1 rounded bg-bg-elevated px-1 text-[10px]">campus_occupancy</code>.
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {d && (
          <>
            <KpiStat label="Scored students" value={d.summary.totalScored} />
            <KpiStat
              label="Late returns"
              value={d.summary.lateReturns}
              tone={d.summary.lateReturns > 0 ? "warn" : "neutral"}
            />
            <KpiStat
              label="Violations"
              value={d.summary.violations}
              tone={d.summary.violations > 0 ? "bad" : "neutral"}
            />
            <KpiStat label="On campus now" value={onCampus.length} />
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="date"
          value={date}
          max={new Date().toISOString().slice(0, 10)}
          onChange={(e) => setDate(e.target.value)}
          className="surface-card min-h-9 bg-bg-surface px-3 py-1.5 text-xs"
        />
        {tab === "scores" && (
          <>
            {(
              [
                ["all", "All"],
                ["late", "Late only"],
                ["violation", "Violations"],
                ["low", "Low score (<80)"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={`min-h-9 rounded-md px-3 text-xs font-semibold ${
                  filter === k
                    ? "bg-action-primary text-white"
                    : "bg-bg-elevated text-text-secondary"
                }`}
              >
                {label}
              </button>
            ))}
          </>
        )}
        <div className="ml-auto flex gap-1.5">
          <button
            type="button"
            onClick={() => setTab("scores")}
            className={`min-h-9 rounded-md px-3 text-xs font-semibold ${
              tab === "scores" ? "bg-action-primary text-white" : "bg-bg-elevated text-text-secondary"
            }`}
          >
            Daily scores
          </button>
          <button
            type="button"
            onClick={() => setTab("tonight")}
            className={`min-h-9 rounded-md px-3 text-xs font-semibold ${
              tab === "tonight" ? "bg-action-primary text-white" : "bg-bg-elevated text-text-secondary"
            }`}
          >
            Tonight
          </button>
        </div>
      </div>

      {tab === "scores" &&
        (filtered.length === 0 ? (
          <EmptyState
            title="No curfew records"
            description={`No scored records for ${date} with the current filter.`}
            reason="filtered_out"
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border bg-bg-surface">
            <ul className="divide-y divide-border">
              {filtered.map((s) => (
                <li key={s.student_user_id} className="flex items-center gap-3 p-3 text-xs">
                  <span
                    className={`size-9 shrink-0 rounded-full flex items-center justify-center text-sm font-bold ${
                      s.score >= 80
                        ? "bg-emerald-500/10 text-emerald-600"
                        : s.score >= 50
                          ? "bg-action-warning/10 text-action-warning"
                          : "bg-action-danger/10 text-action-danger"
                    }`}
                  >
                    {s.score}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-text-primary">{s.name}</p>
                    <p className="text-[10px] text-text-muted">
                      {s.department ?? "—"} · {s.on_time_returns} on-time · {s.late_returns} late ·{" "}
                      {s.violations} violations
                    </p>
                  </div>
                  {s.violations > 0 && <ShieldOff className="size-4 text-action-danger" />}
                  {s.late_returns > 0 && <AlarmClock className="size-4 text-action-warning" />}
                </li>
              ))}
            </ul>
          </div>
        ))}

      {tab === "tonight" &&
        (onCampus.length === 0 ? (
          <EmptyState
            title="No students on campus"
            description="Campus occupancy is empty right now."
            reason="clear_queue"
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border bg-bg-surface">
            <ul className="divide-y divide-border">
              {onCampus.map((o) => (
                <li key={o.student_user_id} className="flex items-center gap-3 p-3 text-xs">
                  <Users className="size-4 shrink-0 text-action-info" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-text-primary">{o.name}</p>
                    <p className="text-[10px] text-text-muted">
                      {o.first_in
                        ? `In since ${new Date(o.first_in).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`
                        : "In since shift start"}
                      {o.last_out ? ` · last out ${new Date(o.last_out).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}` : ""}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-action-primary/10 px-2 py-0.5 text-[10px] font-semibold text-action-primary">
                    On campus
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}

      <p className="flex items-center gap-1.5 text-[10px] text-text-muted">
        <Moon className="size-3.5" />
        Curfew scores are per-student daily aggregates; they are NOT shift
        attendance and NOT live GPS.
      </p>
    </div>
  );
}
