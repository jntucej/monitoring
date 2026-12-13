"use client";

/**
 * Small reusable identity UI primitives.
 *
 * IdentityPageHeader, IdentityStatCard, IdentityStatusBadge, IdentityEmptyState,
 * IdentityLoadingState, IdentityErrorState, IdentityConfirmDialog.
 *
 * All use existing design tokens (border, bg-elevated, text-muted, action-*)
 * — no new UI framework.
 */

import { ReactNode, useEffect, useState } from "react";
import { Loader2, AlertTriangle, Inbox } from "lucide-react";

export function IdentityPageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="text-sm text-text-muted mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function IdentityStatCard({
  label,
  value,
  delta,
  tone = "neutral",
  icon,
  onClick,
}: {
  label: string;
  value: string | number;
  delta?: string;
  tone?: "neutral" | "success" | "warn" | "danger" | "info";
  icon?: ReactNode;
  onClick?: () => void;
}) {
  const tones: Record<string, string> = {
    neutral: "text-text-primary",
    success: "text-emerald-400",
    warn: "text-amber-400",
    danger: "text-rose-400",
    info: "text-sky-400",
  };
  const Wrapper = onClick ? "button" : "div";
  const cls = `rounded-xl border border-border bg-bg-elevated p-4 text-left transition ${onClick ? "hover:border-action-primary/40 hover:ring-1 hover:ring-action-primary/20 cursor-pointer" : ""}`;
  return (
    <Wrapper type={onClick ? ("button" as never) : undefined} onClick={onClick} className={cls}>
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-text-muted">{label}</span>
        {icon && <span className={tones[tone]}>{icon}</span>}
      </div>
      <div className={`text-2xl font-bold tabular-nums ${tones[tone]}`}>{value}</div>
      {delta && <div className="text-[11px] text-text-muted mt-1">{delta}</div>}
    </Wrapper>
  );
}

const STATUS_STYLES: Record<string, string> = {
  active: "bg-emerald-500/15 text-emerald-400 border-emerald-500/25",
  linked: "bg-emerald-500/15 text-emerald-400 border-emerald-500/25",
  completed: "bg-emerald-500/15 text-emerald-400 border-emerald-500/25",
  inactive: "bg-slate-500/15 text-slate-400 border-slate-500/25",
  unlinked: "bg-slate-500/15 text-slate-400 border-slate-500/25",
  suspended: "bg-rose-500/15 text-rose-400 border-rose-500/25",
  revoked: "bg-rose-500/15 text-rose-400 border-rose-500/25",
  failed: "bg-rose-500/15 text-rose-400 border-rose-500/25",
  pending_approval: "bg-amber-500/15 text-amber-400 border-amber-500/25",
  provisioned: "bg-sky-500/15 text-sky-400 border-sky-500/25",
  expired: "bg-amber-500/15 text-amber-400 border-amber-500/25",
  conflict: "bg-rose-500/15 text-rose-400 border-rose-500/25",
  simulated: "bg-sky-500/15 text-sky-400 border-sky-500/25",
  configured: "bg-emerald-500/15 text-emerald-400 border-emerald-500/25",
  unavailable: "bg-rose-500/15 text-rose-400 border-rose-500/25",
  partial: "bg-amber-500/15 text-amber-400 border-amber-500/25",
  pending: "bg-amber-500/15 text-amber-400 border-amber-500/25",
};

export function IdentityStatusBadge({ status }: { status: string }) {
  const cls = STATUS_STYLES[status] ?? "bg-slate-500/15 text-slate-400 border-slate-500/25";
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${cls}`}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}

export function IdentityEmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="py-10 text-center">
      <Inbox className="w-8 h-8 mx-auto text-text-muted opacity-40" />
      <p className="text-sm text-text-muted mt-3">{title}</p>
      {hint && <p className="text-xs text-text-muted/70 mt-1">{hint}</p>}
    </div>
  );
}

export function IdentityLoadingState({ label = "Loading…" }: { label?: string }) {
  return (
    <div className="py-10 flex items-center justify-center gap-2 text-text-muted text-sm">
      <Loader2 className="w-4 h-4 animate-spin" />
      {label}
    </div>
  );
}

export function IdentityErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-4 flex items-start gap-3">
      <AlertTriangle className="w-4 h-4 text-rose-400 mt-0.5 shrink-0" />
      <div className="flex-1">
        <p className="text-sm text-rose-300">{message}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-2 text-xs font-medium text-rose-400 hover:underline"
          >
            Retry
          </button>
        )}
      </div>
    </div>
  );
}

export function IdentityConfirmDialog({
  open,
  title,
  body,
  confirmLabel = "Confirm",
  danger,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onCancel]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-black/50" onClick={onCancel} />
      <div
        role="dialog"
        aria-modal="true"
        className="relative w-full max-w-md rounded-2xl border border-border bg-bg-surface p-5 shadow-2xl"
      >
        <h3 className="text-base font-semibold">{title}</h3>
        <p className="text-sm text-text-muted mt-2">{body}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-border px-3 py-1.5 text-sm text-text-secondary hover:bg-bg-elevated"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium text-white ${danger ? "bg-rose-600 hover:bg-rose-700" : "bg-action-primary hover:brightness-110"}`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
