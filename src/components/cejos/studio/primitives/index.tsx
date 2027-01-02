// src/components/cejos/studio/primitives/index.tsx
// ─────────────────────────────────────────────────────────────────────────────
// Phase 4 Workstream A — shared Studio design primitives.
//
// Every CEJ Studio workspace previously hand-rolled its own page header,
// refresh button, loading skeleton, empty state, and error state, producing
// seven near-identical copies with subtle drift (spacing, icon size, copy).
// This module is the single source for those patterns so the workspaces stay
// visually and behaviourally consistent.
//
// Rules honoured (Phase 4 §1):
//   · Preserves the existing light-theme shell + studio.css classes
//     (studio-surface / studio-eyebrow / studio-skeleton / studio-scroll).
//   · No arbitrary inline styling — all tokens come from cejos.css + Tailwind.
//   · Behaviour-preserving: the extracted components render the same markup
//     the workspaces already used, so nothing changes for the user.
//   · Accessible by construction (Phase 4 §3): semantic elements, aria-live
//     for async state, focus-visible rings, reduced-motion respected via the
//     existing cejos.css media query.
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import type { ReactNode } from "react";
import { AlertTriangle, Inbox, RefreshCw } from "lucide-react";

/**
 * Standard workspace page header: eyebrow + title + optional description, with
 * an optional trailing action slot (typically a RefreshButton).
 */
export function StudioPageHeader({
  eyebrow,
  title,
  description,
  actions,
}: {
  eyebrow: string;
  title: string;
  description?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="studio-eyebrow">{eyebrow}</p>
        <h1 className="mt-1 text-xl font-semibold tracking-tight text-slate-900">
          {title}
        </h1>
        {description && (
          <p className="mt-1 max-w-xl text-xs leading-relaxed text-slate-500">
            {description}
          </p>
        )}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}

/**
 * The standard refresh button. Spins while `loading`, disables while loading so
 * a double-click cannot fire two fetches.
 */
export function RefreshButton({
  onClick,
  loading,
  label = "Refresh",
}: {
  onClick: () => void;
  loading?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      aria-busy={loading || undefined}
      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:opacity-50"
    >
      <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden />
      {label}
    </button>
  );
}

/**
 * A loading skeleton block. `rows` renders that many stacked bars; otherwise a
 * single block of `className` height is shown.
 */
export function LoadingSkeleton({
  rows = 1,
  className = "h-20",
}: {
  rows?: number;
  className?: string;
}) {
  return (
    <div className="grid gap-3" role="status" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className={`studio-skeleton rounded-2xl ${className}`} />
      ))}
    </div>
  );
}

/**
 * Standard empty state: an icon, a heading, and a hint. Used when a source
 * answered successfully but has nothing to show (never a fabricated value).
 */
export function EmptyState({
  icon,
  title,
  hint,
}: {
  icon?: ReactNode;
  title: string;
  hint?: ReactNode;
}) {
  return (
    <div className="studio-surface p-8 text-center">
      <div className="mx-auto flex size-10 items-center justify-center text-slate-300">
        {icon ?? <Inbox className="size-6" aria-hidden />}
      </div>
      <p className="mt-3 text-sm font-medium text-slate-700">{title}</p>
      {hint && <p className="mt-1 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

/**
 * Standard error + recovery state. Surfaces the failure message and offers a
 * retry. Never renders a fabricated success.
 */
export function ErrorState({
  message,
  onRetry,
  title = "Something went wrong",
}: {
  message: string;
  onRetry?: () => void;
  title?: string;
}) {
  return (
    <div className="studio-surface p-8 text-center" role="alert">
      <AlertTriangle className="mx-auto size-6 text-rose-300" aria-hidden />
      <p className="mt-3 text-sm font-medium text-slate-700">{title}</p>
      <p className="mt-1 text-xs text-slate-500">{message}</p>
      {onRetry && (
        <div className="mt-4">
          <RefreshButton onClick={onRetry} label="Try again" />
        </div>
      )}
    </div>
  );
}

/**
 * A standard status chip (health / verdict). Pairs a coloured dot with a text
 * label so status is never communicated by colour alone (Phase 4 §3).
 */
export function StatusChip({
  label,
  tone,
  title,
}: {
  label: string;
  tone: "healthy" | "degraded" | "unavailable" | "unknown" | "neutral";
  title?: string;
}) {
  const meta: Record<string, { dot: string; cls: string }> = {
    healthy: { dot: "bg-emerald-500", cls: "text-emerald-700 border-emerald-200 bg-emerald-50" },
    degraded: { dot: "bg-amber-500", cls: "text-amber-700 border-amber-200 bg-amber-50" },
    unavailable: { dot: "bg-rose-500", cls: "text-rose-700 border-rose-200 bg-rose-50" },
    unknown: { dot: "bg-slate-300", cls: "text-slate-500 border-slate-200 bg-slate-50" },
    neutral: { dot: "bg-sky-500", cls: "text-sky-700 border-sky-200 bg-sky-50" },
  };
  const m = meta[tone] ?? meta.neutral;
  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase tracking-wider ${m.cls}`}
    >
      <span className={`size-1.5 rounded-full ${m.dot}`} aria-hidden />
      {label}
    </span>
  );
}

/**
 * A standard section surface (card) with optional title row. Wraps the shared
 * studio-surface styling so every panel reads the same.
 */
export function StudioPanel({
  title,
  actions,
  children,
  className = "",
}: {
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`studio-surface p-4 sm:p-5 ${className}`}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && (
            <h2 className="text-sm font-semibold tracking-tight text-slate-900">
              {title}
            </h2>
          )}
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
