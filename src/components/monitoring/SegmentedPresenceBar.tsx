"use client";
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { SEMANTIC } from "@/lib/monitoring/reference-contracts";

/**
 * Segmented presence + uncategorized split bar.
 * Top of /admin/presence and /principal/people/presence. Clicking a
 * segment either filters the roster or opens the uncategorized drawer.
 * 100% backend-driven — no hardcoded roles or departments.
 */
export function SegmentedPresenceBar({
  segments,
  onUncategorizedClick,
}: {
  segments: Array<{
    label: string;
    count: number;
    isUncat?: boolean;
    ref?: { entityType: string; entityId: string; tab?: string; filters?: Record<string, string> };
  }>;
  onUncategorizedClick?: () => void;
}) {
  const total = segments.reduce((s, x) => s + x.count, 0);
  if (total === 0) {
    return <p className="text-sm text-text-muted">No presence data yet.</p>;
  }

  const colorFor = (label: string, isUncat?: boolean) => {
    if (isUncat) return SEMANTIC.uncategorized;
    if (label === "PRESENT") return SEMANTIC.present;
    if (label === "ON_PASS") return SEMANTIC.warning;
    if (label === "ABSENT") return SEMANTIC.absent;
    if (label === "UNMATCHED_PUNCH") return SEMANTIC.breach;
    return SEMANTIC.neutral;
  };

  return (
    <div className="space-y-2">
      <div className="flex h-8 w-full overflow-hidden rounded-md bg-bg-elevated">
        {segments.map((s) => (
          <button
            key={s.label}
            type="button"
            className={`relative flex-1 border-r border-border/40 last:border-r-0 text-left ${colorFor(s.label, s.isUncat)}`}
            style={{ width: `${(s.count / total) * 100}%` }}
            onClick={() => s.isUncat ? onUncategorizedClick?.() : undefined}
            title={`${s.label}: ${s.count} (${Math.round((s.count / total) * 100)}%)`}
          >
            <span className="flex h-full items-center justify-center px-1 text-xs font-semibold tabular-nums">
              {s.count}
            </span>
            <span className="absolute bottom-0.5 left-1 text-[10px] opacity-70">{s.label}</span>
          </button>
        ))}
      </div>
      <p className="text-xs text-text-muted">
        {segments.map((s) => `${s.label} ${s.count}`).join(" · ")} · total {total}
      </p>
    </div>
  );
}

/**
 * Stacked taxonomy breakdown bars. Each bar is one node in the
 * backend-derived hierarchy; click to filter or drill into inspector.
 */
export function HierarchicalTaxonomyBars({
  rows,
  onSelect,
}: {
  rows: Array<{ key: string; label: string; present: number; absent: number; onPass: number; targetMins?: number; ref?: { entityType: string; entityId: string } }>;
  onSelect?: (key: string) => void;
}) {
  const max = Math.max(1, ...rows.map((r) => r.present + r.absent + r.onPass));
  return (
    <div className="space-y-2">
      {rows.map((r) => {
        const pPct = (r.present / max) * 100;
        const aPct = (r.absent / max) * 100;
        const oPct = (r.onPass / max) * 100;
        return (
          <button
            key={r.key}
            type="button"
            onClick={() => onSelect?.(r.key)}
            className="flex w-full items-center gap-3 rounded-md border border-border px-2 py-1.5 text-left hover:border-action-primary"
          >
            <span className="w-32 truncate text-xs font-semibold">{r.label}</span>
            <span className="flex h-4 flex-1 overflow-hidden rounded bg-bg-elevated">
              <span style={{ width: `${pPct}%`, background: "#10b981" }} />
              <span style={{ width: `${oPct}%`, background: "#f59e0b" }} />
              <span style={{ width: `${aPct}%`, background: "#64748b" }} />
            </span>
            <span className="w-36 text-right font-mono text-[11px] tabular-nums text-text-muted">
              {r.present}P · {r.onPass}Pass · {r.absent}A
            </span>
          </button>
        );
      })}
    </div>
  );
}
