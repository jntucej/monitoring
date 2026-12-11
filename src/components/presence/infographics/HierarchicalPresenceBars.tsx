"use client";
import React from "react";
import { useRouter } from "next/navigation";

export interface PresenceBarRow { label: string; present: number; absent: number; onPass?: number; key: string; }

export function HierarchicalPresenceBars({
  rows, onSelect, hrefFor,
}: {
  rows: PresenceBarRow[];
  onSelect?: (key: string, label: string) => void;
  hrefFor?: (key: string) => string;
}) {
  const router = useRouter();
  if (!rows.length) return <p className="text-sm text-text-muted">No breakdown yet.</p>;
  const max = Math.max(1, ...rows.map((r) => r.present + r.absent + (r.onPass ?? 0)));
  return (
    <div className="space-y-2">
      {rows.map((r) => {
        const total = r.present + r.absent + (r.onPass ?? 0);
        const presentPct = (r.present / max) * 100;
        const absentPct = (r.absent / max) * 100;
        const passPct = ((r.onPass ?? 0) / max) * 100;
        return (
          <button key={r.key} type="button"
            onClick={() => { if (onSelect) onSelect(r.key, r.label); else if (hrefFor) router.push(hrefFor(r.key)); }}
            className="flex w-full items-center gap-3 rounded-md border border-border px-2 py-1.5 text-left hover:border-action-primary"
            aria-label={`${r.label}: ${r.present} present, ${r.absent} absent`}>
            <span className="w-32 truncate text-xs font-semibold">{r.label}</span>
            <span className="flex h-4 flex-1 overflow-hidden rounded bg-bg-elevated">
              <span style={{ width: `${presentPct}%`, background: "#10b981" }} />
              <span style={{ width: `${absentPct}%`, background: "#64748b" }} />
              <span style={{ width: `${passPct}%`, background: "#f59e0b" }} />
            </span>
            <span className="w-36 text-right font-mono text-[11px] tabular-nums text-text-muted">
              {r.present}P · {r.absent}A{r.onPass ? ` · ${r.onPass}Pass` : ""} / {total}
            </span>
          </button>
        );
      })}
    </div>
  );
}
