"use client";

import { CapabilityUnavailableError } from "@/lib/cejos/contracts";
import { cn } from "@/lib/utils";

export function CejosSpinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-12 text-muted">
      <div className="size-5 border-2 border-teal/30 border-t-teal rounded-full animate-spin" />
      {label && <span className="text-xs">{label}</span>}
    </div>
  );
}

export function errorMessage(error: unknown): string {
  if (error instanceof CapabilityUnavailableError) return error.message;
  return error instanceof Error ? error.message : "Request failed";
}

export function ErrorNotice({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry?: () => void;
}) {
  const unavailable = error instanceof CapabilityUnavailableError;
  return (
    <div className="rounded-xl border border-amber/20 bg-amber/5 p-5">
      <p className="text-sm font-semibold text-amber">
        {unavailable ? "Not available in live mode" : "Failed to load"}
      </p>
      <p className="mt-1 text-xs text-foreground/70">{errorMessage(error)}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="mt-3 rounded-md border border-border bg-surface-2 px-3 py-1.5 text-xs text-foreground/80 hover:border-border-hover"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function MockNotice({ children }: { children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-amber/20 bg-amber/5 px-3 py-2 text-[11px] text-foreground/70">
      <span className="rounded-full bg-amber/10 border border-amber/20 px-2 py-0.5 text-[9px] font-medium text-amber uppercase tracking-wider">
        Mock fixture
      </span>
      <span>
        {children ??
          "Values shown are fixture data for the mock runtime, not live telemetry."}
      </span>
    </div>
  );
}

export function StatusPill({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium",
        className
      )}
    >
      {children}
    </span>
  );
}
