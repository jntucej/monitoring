"use client";

// src/components/operator/shared/OperatorLoading.tsx
// Operator-specific copy of @/components/shared/LoadingStates

import React from "react";

export function OperatorPageLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="mx-auto w-full max-w-6xl space-y-5 px-4 py-5 sm:px-6 sm:py-6 lg:px-8"
    >
      <div className="animate-pulse space-y-4">
        <div className="h-8 w-1/2 rounded-xl bg-bg-elevated sm:w-1/3" />
        <div className="h-4 w-full rounded-lg bg-bg-elevated" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="h-24 rounded-xl bg-bg-elevated" />
          <div className="h-24 rounded-xl bg-bg-elevated" />
          <div className="h-24 rounded-xl bg-bg-elevated" />
        </div>
        <div className="h-40 rounded-xl bg-bg-elevated" />
      </div>
      <span className="sr-only">Loading page...</span>
    </div>
  );
}

export function OperatorWidgetLoading() {
  return (
    <div
      className="surface-card animate-pulse space-y-3 bg-bg-surface p-4 sm:p-5"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <div className="h-4 w-1/4 rounded bg-bg-elevated" />
      <div className="h-4 w-1/2 rounded bg-bg-elevated" />
      <div className="h-20 rounded-lg bg-bg-elevated" />
      <span className="sr-only">Loading widget...</span>
    </div>
  );
}

export function OperatorTableLoading(rows = 5) {
  return (
    <div className="w-full overflow-x-auto rounded-xl border border-border bg-bg-surface">
      <table className="w-full min-w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-text-muted">
            <th className="p-4 font-medium">Column 1</th>
            <th className="p-4 font-medium">Column 2</th>
            <th className="p-4 font-medium">Column 3</th>
            <th className="p-4 font-medium">Column 4</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {Array.from({ length: rows }).map((_, i) => (
            <tr key={i} className="animate-pulse">
              <td className="p-4"><div className="h-4 w-24 rounded bg-bg-elevated" /></td>
              <td className="p-4"><div className="h-4 w-20 rounded bg-bg-elevated" /></td>
              <td className="p-4"><div className="h-4 w-16 rounded bg-bg-elevated" /></td>
              <td className="p-4"><div className="h-4 w-24 rounded bg-bg-elevated" /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function OperatorTableSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" className="animate-pulse space-y-2">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-12 w-full rounded-xl bg-bg-elevated" />
      ))}
      <span className="sr-only">Loading table data...</span>
    </div>
  );
}

export function OperatorCardSkeleton({ height = "h-32" }: { height?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`${height} flex w-full animate-pulse items-center justify-center rounded-xl bg-bg-elevated`}
    >
      <span className="sr-only">Loading content...</span>
    </div>
  );
}

export function OperatorLoadingStates() {
  return (
    <div className="flex items-center justify-center p-8 text-sm text-text-muted">
      Loading…
    </div>
  );
}

// UI-audit fix 7: delegate to the shared skeleton system. The local
// definitions above are kept so existing call sites keep compiling, but
// new code should use PageSkeleton / WidgetSkeleton / TableSkeleton from
// @/components/shared/Spinner.
export { PageSkeleton, WidgetSkeleton, TableSkeleton, Spinner } from "@/components/shared/Spinner";
