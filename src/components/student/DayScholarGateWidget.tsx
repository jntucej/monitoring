"use client";

/**
 * DayScholarGateWidget — the day scholar's ONLY gate surface.
 *
 * No pass/quarta UI: day scholars are in/out on their own authority. This
 * widget shows their gate in/out history (movement logs from the last 30
 * days) and their next expected return if a day-out was requested.
 */
import { useEffect, useMemo, useState } from "react";
import {
  History,
  LogIn,
  LogOut,
  ShieldAlert,
  AlertTriangle,
} from "lucide-react";
import { getAuthHeaders, cn } from "@/lib/utils";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";

interface GateMove {
  direction: string;
  reason: string | null;
  at: string;
  gate: string | null;
  operator: string | null;
  curfewViolation: boolean;
  category: string | null;
}

export function DayScholarGateWidget() {
  const [moves, setMoves] = useState<GateMove[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/student/pass-profile", { headers: getAuthHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (cancelled || !j?.data?.gateHistory) return;
        setMoves(j.data.gateHistory as GateMove[]);
      })
      .catch(() => {
        if (!cancelled) setError("Unable to load gate history.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const counts = useMemo(() => {
    if (!moves) return null;
    const c = { in: 0, out: 0, violations: 0 };
    for (const m of moves) {
      if (m.direction === "IN") c.in++;
      else c.out++;
      if (m.curfewViolation) c.violations++;
    }
    return c;
  }, [moves]);

  if (moves === null && !error) {
    return (
      <WidgetBoundary name="day-scholar-gate-history">
        <PageLoading />
      </WidgetBoundary>
    );
  }

  return (
    <WidgetBoundary name="day-scholar-gate-history">
      <div className="rounded-xl border border-border bg-bg-elevated p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-action-primary" />
            <h3 className="text-sm font-semibold text-text-primary">
              Gate In/Out History
            </h3>
          </div>
          <span className="text-[10px] text-text-muted">
            Last 30 days · {moves?.length ?? 0} scans
          </span>
        </div>

        <p className="mb-3 text-[11px] text-text-muted">
          Day scholars use the gate on their own authority — no pass or approval
          needed. Your scan history is shown here.
        </p>

        {counts && (
          <div className="grid grid-cols-3 gap-2 mb-3">
            <div className="rounded-lg border border-border bg-bg-base p-2 text-center">
              <p className="text-lg font-bold text-action-success">
                {counts.in}
              </p>
              <p className="text-[10px] text-text-muted">In scans</p>
            </div>
            <div className="rounded-lg border border-border bg-bg-base p-2 text-center">
              <p className="text-lg font-bold text-text-primary">
                {counts.out}
              </p>
              <p className="text-[10px] text-text-muted">Out scans</p>
            </div>
            <div className="rounded-lg border border-border bg-bg-base p-2 text-center">
              <p
                className={cn(
                  "text-lg font-bold",
                  counts.violations > 0
                    ? "text-action-danger"
                    : "text-text-muted",
                )}
              >
                {counts.violations}
              </p>
              <p className="text-[10px] text-text-muted">Curfew flags</p>
            </div>
          </div>
        )}

        {error ? (
          <p className="text-xs text-action-danger">{error}</p>
        ) : moves && moves.length === 0 ? (
          <p className="py-4 text-center text-xs text-text-muted">
            No gate scans recorded yet.
          </p>
        ) : (
          <ul className="divide-y divide-border max-h-72 overflow-auto">
            {moves!.map((m, i) => (
              <li key={i} className="flex items-start gap-2.5 px-1 py-2">
                {m.direction === "IN" ? (
                  <LogIn
                    className={cn(
                      "mt-0.5 h-4 w-4 shrink-0",
                      m.curfewViolation
                        ? "text-action-danger"
                        : "text-action-success",
                    )}
                  />
                ) : (
                  <LogOut
                    className={cn(
                      "mt-0.5 h-4 w-4 shrink-0",
                      m.curfewViolation
                        ? "text-action-danger"
                        : "text-text-secondary",
                    )}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "text-xs font-medium",
                        m.direction === "IN"
                          ? "text-action-success"
                          : "text-text-primary",
                      )}
                    >
                      {m.direction === "IN" ? "In" : "Out"}
                      {m.category ? (
                        <span className="ml-1.5 text-[10px] text-text-muted">
                          · {m.category}
                        </span>
                      ) : null}
                    </span>
                    <span className="text-[10px] tabular-nums text-text-muted">
                      {new Date(m.at).toLocaleString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-text-muted">
                    {m.gate ?? "Gate"}
                    {m.operator ? ` · ${m.operator}` : ""}
                    {m.reason ? ` · ${m.reason}` : ""}
                  </p>
                  {m.curfewViolation && (
                    <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] text-action-danger">
                      <AlertTriangle className="h-3 w-3" /> Curfew violation
                      flagged
                    </p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}

        {counts && counts.violations > 0 && (
          <div className="mt-3 flex items-center gap-2 rounded-lg bg-amber-500/10 p-2.5 text-[11px] text-amber-700">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>
              {counts.violations} curfew flag(s) this period. Repeated
              violations are escalated to your warden.
            </span>
          </div>
        )}
      </div>
    </WidgetBoundary>
  );
}

export default DayScholarGateWidget;
