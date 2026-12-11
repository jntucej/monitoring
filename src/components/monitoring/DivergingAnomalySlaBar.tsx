"use client";
import { useMemo, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { SEMANTIC, recordHref, type RecordRef } from "@/lib/monitoring/reference-contracts";
import type { AnomalyWatchRow, SlaBottleneckRow } from "@/lib/monitoring/reference-contracts";

/**
 * Diverging Anomaly & SLA Watch bar.
 * Left side: healthy / on-time. Right side: open anomalies by type with
 * average SLA. Clicking a row opens the anomaly in the inspector or routes
 * into the queue with the type pre-filtered.
 */
export function DivergingAnomalySlaBar({
  rows,
}: {
  rows: AnomalyWatchRow[];
}) {
  const [filter, setFilter] = useState<string>("");
  const router = useRouter();

  const maxOpen = Math.max(1, ...rows.map((r) => r.openCount));

  return (
    <div className="space-y-2">
      {rows.map((r) => {
        const openPct = (r.openCount / maxOpen) * 100;
        const healthyPct = 100 - openPct;
        const cls = r.openCount > 0 ? SEMANTIC.warning : SEMANTIC.healthy;
        return (
          <button
            key={r.anomalyType}
            type="button"
            onClick={() => {
              const next = filter === r.anomalyType ? "" : r.anomalyType;
              setFilter(next);
              if (next) router.push(`/admin/anomalies?type=${encodeURIComponent(next)}`);
            }}
            className="flex w-full items-center gap-3 rounded-md border border-border px-2 py-1.5 text-left hover:border-action-primary"
          >
            <span className="w-40 truncate text-xs font-semibold">{r.anomalyType}</span>
            <span className="flex h-4 flex-1 overflow-hidden rounded bg-bg-elevated">
              <span style={{ width: `${healthyPct}%`, background: "#10b981" }} />
              <span style={{ width: `${openPct}%`, background: "#f59e0b" }} />
            </span>
            <span className="w-36 text-right font-mono text-[11px] tabular-nums text-text-muted">
              {r.openCount} open · {r.resolvedToday} resolved · {r.avgSlaMins}m avg
            </span>
          </button>
        );
      })}
      {filter && (
        <button
          type="button"
          onClick={() => { setFilter(""); router.push("/admin/anomalies"); }}
          className="rounded-md border px-2 py-0.5 text-xs"
        >
          Clear filter
        </button>
      )}
    </div>
  );
}

/**
 * SLA Bottleneck & Delegation strip.
 * Per-stage p50/p90 latency, active leave-delegate count, and overdue
 * deadline_watches. Click a stage to open /sysadmin/kernel with the watch
 * pre-filtered.
 */
export function SlaBottleneckDelegationStrip({
  rows,
}: {
  rows: SlaBottleneckRow[];
}) {
  const router = useRouter();
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map((r) => (
        <button
          key={r.stage}
          type="button"
          onClick={() => router.push(`/sysadmin/kernel?stage=${encodeURIComponent(r.stage)}`)}
          className="rounded-md border border-border bg-bg-elevated p-3 text-left hover:border-action-primary"
        >
          <div className="flex items-baseline justify-between text-xs font-semibold">
            <span>{r.stage}</span>
            <span className="font-mono tabular-nums text-text-muted">
              p50 {r.p50Mins}m · p90 {r.p90Mins}m
            </span>
          </div>
          <div className="mt-2 flex gap-2 text-[11px]">
            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-400">
              {r.activeDelegates} delegates
            </span>
            <span className={`rounded px-1.5 py-0.5 ${r.overdueWatches > 0 ? "bg-rose-500/15 text-rose-400" : "bg-emerald-500/15 text-emerald-400"}`}>
              {r.overdueWatches} overdue
            </span>
          </div>
        </button>
      ))}
    </div>
  );
}

/**
 * Muster gauge grouped by block/department with an explicit
 * Uncategorized slice. Rendered at /admin/muster and /supervisor/muster.
 */
export function MusterProgressGauge({
  total,
  groups,
}: {
  total: number;
  groups: Array<{ group: string; safe: number; needsAssistance: number; unaccounted: number; total: number; isUncat?: boolean }>;
}) {
  const accounted = groups.reduce((s, g) => s + g.safe + g.needsAssistance, 0);
  const pct = total ? Math.round((accounted / total) * 100) : 0;
  const r = 44;
  const circ = 2 * Math.PI * r;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-4">
        <svg width="110" height="110" viewBox="0 0 110 110" role="img" aria-label={`${accounted}/${total} accounted`}>
          <circle cx="55" cy="55" r={r} fill="none" stroke="#e2e8f0" strokeWidth="8" />
          <circle
            cx="55" cy="55" r={r} fill="none"
            stroke={pct >= 100 ? "#10b981" : "#f59e0b"}
            strokeWidth="8"
            strokeDasharray={`${(pct / 100) * circ} ${circ}`}
            transform="rotate(-90 55 55)"
          />
          <text x="55" y="58" textAnchor="middle" fontSize="20" fontWeight="700" fill="currentColor">
            {accounted}/{total}
          </text>
        </svg>
        <div className="text-sm">
          <div className="font-semibold">Accounted</div>
          <div className="text-xs text-text-muted">{pct}% of total present</div>
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {groups.map((g) => {
          const cls = g.isUncat ? SEMANTIC.uncategorized : g.needsAssistance > 0 ? SEMANTIC.breach : SEMANTIC.healthy;
          return (
            <div key={g.group} className={`rounded-md border border-border p-2 ${cls.split(" ")[1]}`}>
              <div className="flex items-baseline justify-between text-xs font-semibold">
                <span>{g.group}</span>
                <span className="font-mono tabular-nums text-text-muted">
                  {g.safe + g.needsAssistance}/{g.total}
                </span>
              </div>
              <div className="mt-1 flex gap-2 text-[11px]">
                <span className="text-emerald-400">Safe {g.safe}</span>
                <span className="text-rose-400">Help {g.needsAssistance}</span>
                <span className="text-slate-400">Unaccounted {g.unaccounted}</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
