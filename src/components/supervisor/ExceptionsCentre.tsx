"use client";

/**
 * Part 11 — `/supervisor/response/exceptions` real data view.
 *
 * Shows automated access rejections (corrected scans, `is_correction = TRUE`)
 * and repeated-scan patterns from `movement_logs` for a selected date.
 * Purely gate-verification events — NOT shift attendance, NOT GPS.
 */

import { useMemo, useState } from "react";
import { useApiResource } from "@/hooks/useApiResource";
import { ShieldOff, Repeat, ListFilter } from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { ListSkeleton } from "@/components/shared/ListSkeleton";
import { KpiStat } from "@/components/supervisor/ShiftOpsPrimitives";

interface ExceptionsResponse {
  data: {
    date: string;
    corrections: Array<{
      id: string;
      direction: string;
      location_name: string | null;
      person_name: string | null;
      person_code: string | null;
      person_role: string | null;
      timestamp: string;
      is_correction: boolean;
    }>;
    repeatedScans: Array<{
      user_id: string;
      person_name: string | null;
      person_code: string | null;
      location_name: string | null;
      direction: string;
      window_start: string;
      scan_count: number;
    }>;
    summary: { corrections: number; repeatPatterns: number };
  };
}

export function ExceptionsCentre() {
  const [tab, setTab] = useState<"corrections" | "repeats">("corrections");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));

  const { data, loading } = useApiResource<ExceptionsResponse>(
    `/api/supervisor/exceptions?date=${date}`,
    { ttlMs: 60_000 }
  );

  const d = data?.data;

  const filteredCorrections = useMemo(() => {
    const all = d?.corrections ?? [];
    return all.filter((c) => c.location_name || c.person_name);
  }, [d]);

  if (!d && loading) return <ListSkeleton rows={5} />;

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-bold text-text-primary">Gate Exceptions</h1>
        <p className="text-xs text-text-muted">
          Automated access corrections + repeated-scan patterns (gate verification events,
          NOT shift attendance).
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="surface-card min-h-9 bg-bg-surface px-3 py-1.5 text-xs"
        />
        <div className="ml-auto flex gap-1.5">
          <button
            type="button"
            onClick={() => setTab("corrections")}
            className={`min-h-9 rounded-md px-3 text-xs font-semibold ${
              tab === "corrections" ? "bg-action-primary text-white" : "bg-bg-elevated text-text-secondary"
            }`}
          >
            Corrections ({d?.summary.corrections ?? 0})
          </button>
          <button
            type="button"
            onClick={() => setTab("repeats")}
            className={`min-h-9 rounded-md px-3 text-xs font-semibold ${
              tab === "repeats" ? "bg-action-primary text-white" : "bg-bg-elevated text-text-secondary"
            }`}
          >
            Repeat scans ({d?.summary.repeatPatterns ?? 0})
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <KpiStat
          label="Access corrections"
          value={d?.summary.corrections ?? 0}
          tone={(d?.summary.corrections ?? 0) > 0 ? "warn" : "neutral"}
        />
        <KpiStat
          label="Repeat-scan patterns"
          value={d?.summary.repeatPatterns ?? 0}
          tone={(d?.summary.repeatPatterns ?? 0) > 0 ? "bad" : "neutral"}
        />
      </div>

      {tab === "corrections" &&
        (filteredCorrections.length === 0 ? (
          <EmptyState
            title="No access corrections"
            description={`No corrected scans on ${date}.`}
            reason="clear_queue"
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border bg-bg-surface">
            <ul className="divide-y divide-border">
              {filteredCorrections.slice(0, 50).map((c) => (
                <li key={c.id} className="flex items-center gap-3 p-3 text-xs">
                  <ShieldOff className="size-4 shrink-0 text-action-warning" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-text-primary">
                      {c.person_name ?? "Unknown"} ({c.direction})
                    </p>
                    <p className="text-[10px] text-text-muted">
                      {c.location_name ?? "Unknown gate"} ·{" "}
                      {new Date(c.timestamp).toLocaleTimeString("en-IN", {
                        hour: "2-digit",
                        minute: "2-digit",
                        second: "2-digit",
                      })}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-action-warning/10 px-2 py-0.5 text-[10px] font-semibold text-action-warning">
                    Corrected
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}

      {tab === "repeats" &&
        ((d?.repeatedScans ?? []).length === 0 ? (
          <EmptyState
            title="No repeat-scan patterns"
            description="No user scanned the same gate twice in a minute on this date."
            reason="clear_queue"
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border bg-bg-surface">
            <ul className="divide-y divide-border">
              {(d?.repeatedScans ?? []).slice(0, 50).map((r) => (
                <li key={`${r.user_id}-${r.window_start}-${r.direction}`} className="flex items-center gap-3 p-3 text-xs">
                  <Repeat className="size-4 shrink-0 text-action-danger" />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-text-primary">
                      {r.person_name ?? "Unknown"} · {r.direction} × {r.scan_count}
                    </p>
                    <p className="text-[10px] text-text-muted">
                      {r.location_name ?? "Unknown gate"} · window {new Date(r.window_start).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full bg-action-danger/10 px-2 py-0.5 text-[10px] font-semibold text-action-danger">
                    Suspect
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
    </div>
  );
}
