"use client";

// NeedsWiringPill — the compact top-bar "Needs Wiring (N)" indicator.
//
// Shows the caller's role-scoped open-integrity-issue count, the dominant
// detection source (DB_TRIGGER = direct psql insert, IMPORT = quarantined
// CSV row, API = partial write), and opens the WiringDrawer on click.
// Zero silent drops: N > 0 means people/records are waiting on wiring.

import { useState } from "react";
import { useIntegrityInbox } from "./useIntegrityInbox";
import { WiringDrawer } from "./WiringDrawer";

export function NeedsWiringPill({
  enabled = true,
}: {
  /** Set false on shells where the role has no integrity inbox (403). */
  enabled?: boolean;
}) {
  const { data, loading, error } = useIntegrityInbox({ enabled });
  const [open, setOpen] = useState(false);

  // No inbox for this role (403/404) → render nothing, never a false
  // "All wired" claim.
  if (!enabled || loading || error) return null;
  const total = data?.total ?? 0;
  const issues = data?.issues ?? [];
  // Dominant source badge (DB_TRIGGER wins the label: it's the most
  // actionable — a direct-DB insert is waiting on someone).
  const sources = new Map<string, number>();
  for (const i of issues) sources.set(i.detected_source, (sources.get(i.detected_source) ?? 0) + 1);
  const [domSource] = [...sources.entries()].sort((a, b) => b[1] - a[1])[0] ?? [""];

  if (!enabled || loading) return null;
  if (total === 0) {
    return (
      <span
        title="No open integrity issues in your scope"
        className="rounded-full border border-border bg-bg-surface px-3 py-1 text-xs text-text-muted"
      >
        All wired ✓
      </span>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={`Needs wiring (${total}). Dominant source: ${domSource || "unknown"}. Click to triage.`}
        className="flex items-center gap-2 rounded-full border border-action-danger/40 bg-action-danger/10 px-3 py-1 text-xs font-semibold text-action-danger hover:bg-action-danger/20"
      >
        <span className="inline-block h-2 w-2 rounded-full bg-action-danger" />
        Needs Wiring ({total})
        {domSource ? (
          <span className="rounded bg-bg-elevated px-1.5 py-0.5 text-[10px] font-mono text-text-secondary">
            {domSource}
          </span>
        ) : null}
      </button>
      <WiringDrawer open={open} onClose={() => setOpen(false)} />
    </>
  );
}
