"use client";

import React from "react";

interface ContextSituationBarProps {
  roleLabel: string;
  scopeLabel?: string;
  freshnessText?: string;
  onRefresh?: () => void;
}

/**
 * Slim context strip for the compressed student hub.
 * Design tokens per DESIGN_SYSTEM.md: `bg-bg-surface`, `border-border`,
 * `text-text-muted`, `action-primary/success`, `bg-bg-elevated`.
 * Distinct from `components/shared/ContextSituationBar` (full-purpose bar
 * used by the persona pages) — do not merge; prop shapes differ.
 */
export function ContextSituationBar({
  roleLabel = "HOD · CSE",
  scopeLabel,
  freshnessText = "Synced just now",
  onRefresh,
}: ContextSituationBarProps) {
  return (
    <div className="surface-card border border-border bg-bg-surface rounded-xl p-3 mb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
      <div className="flex items-center space-x-2 flex-wrap gap-y-2">
        <span className="px-2.5 py-1 bg-action-primary text-white text-xs font-semibold rounded-lg">
          {roleLabel}
        </span>
        {scopeLabel && (
          <span className="px-2.5 py-1 bg-bg-elevated text-text-secondary border border-border text-xs font-medium rounded-lg">
            {scopeLabel}
          </span>
        )}
      </div>
      <div className="flex items-center space-x-3 text-xs text-text-muted w-full sm:w-auto justify-between sm:justify-end">
        <span className="flex items-center space-x-1.5">
          <span className="w-2 h-2 rounded-full bg-action-success inline-block" aria-hidden></span>
          <span>{freshnessText}</span>
        </span>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            aria-label="Refresh data"
            className="px-2.5 py-1 bg-bg-elevated hover:bg-bg-surface text-text-primary border border-border rounded-lg text-xs font-medium transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center"
          >
            ↻ Sync
          </button>
        )}
      </div>
    </div>
  );
}
