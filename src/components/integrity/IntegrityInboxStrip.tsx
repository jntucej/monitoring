"use client";

// IntegrityInboxStrip — a thin, role-aware top-of-shell strip hosting the
// "Needs Wiring" pill. Reuses the shared (cached) inbox resource so it never
// double-fetches. Renders NOTHING for roles without an integrity inbox
// (403/404) — no empty bordered bar, no false "All wired" claim.
import { useState } from "react";
import { useIntegrityInbox, ruleLabel, type InboxIssue } from "./useIntegrityInbox";
import { WiringDrawer } from "./WiringDrawer";

export function IntegrityInboxStrip({ compact = false }: { compact?: boolean }) {
  const { data, loading, error } = useIntegrityInbox();
  const [drawerOpen, setDrawerOpen] = useState(false);
  // No inbox for this role, or still resolving → render nothing.
  if (loading || error || !data) return null;

  const issues: InboxIssue[] = data.issues ?? [];
  const total = data.total ?? 0;
  const sources = new Map<string, number>();
  for (const i of issues) sources.set(i.detected_source, (sources.get(i.detected_source) ?? 0) + 1);
  const [domSource] = [...sources.entries()].sort((a, b) => b[1] - a[1])[0] ?? [""];

  if (total === 0) {
    return (
      <div className={`flex items-center gap-2 border-b border-border bg-bg-surface px-4 ${compact ? "py-1.5" : "py-2"}`}>
        <span className="text-xs text-text-muted">
          Integrity: <span className="font-semibold text-action-success">All wired ✓</span>
        </span>
      </div>
    );
  }

  return (
    <div className={`flex items-center gap-2 border-b border-action-danger/40 bg-action-danger/5 px-4 ${compact ? "py-1.5" : "py-2"}`}>
      <button
        type="button"
        onClick={() => setDrawerOpen(true)}
        className="flex min-w-0 items-center gap-2 text-left"
        title="Open the Needs-Wiring drawer (Wire Now / Forward with context)"
      >
        <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-action-danger" aria-hidden />
        <span className="text-xs font-semibold text-action-danger">Needs Wiring ({total})</span>
        {domSource ? (
          <span className="hidden rounded bg-bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-text-secondary sm:inline">
            {domSource}
          </span>
        ) : null}
        <span className="hidden truncate text-xs text-text-muted md:inline">
          {issues.slice(0, 2).map((i) => ruleLabel(i.rule)).join(" · ")}
        </span>
      </button>
      <button
        type="button"
        onClick={() => setDrawerOpen(true)}
        className="ml-auto shrink-0 rounded border border-action-danger/40 bg-bg-surface px-2 py-0.5 text-[11px] font-semibold text-action-danger hover:bg-action-danger/10"
      >
        Open inbox →
      </button>
      <WiringDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </div>
  );
}
