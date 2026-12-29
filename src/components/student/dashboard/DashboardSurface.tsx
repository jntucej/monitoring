"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  ChevronRight,
  Minus,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Trend } from "./types";

export type Tone = "ok" | "warn" | "danger" | "info" | "neutral";

export const TONE_TEXT: Record<Tone, string> = {
  ok: "text-action-success",
  warn: "text-action-warning",
  danger: "text-action-danger",
  info: "text-action-info",
  neutral: "text-text-primary",
};

export const TONE_BAR: Record<Tone, string> = {
  ok: "bg-action-success",
  warn: "bg-action-warning",
  danger: "bg-action-danger",
  info: "bg-action-info",
  neutral: "bg-action-primary",
};

export const TONE_SOFT: Record<Tone, string> = {
  ok: "bg-action-success/10 text-action-success border-action-success/20",
  warn: "bg-action-warning/10 text-action-warning border-action-warning/20",
  danger: "bg-action-danger/10 text-action-danger border-action-danger/20",
  info: "bg-action-info/10 text-action-info border-action-info/20",
  neutral: "bg-bg-elevated text-text-secondary border-border",
};

export interface SurfaceProps {
  title: string;
  subtitle?: string;
  icon: LucideIcon;
  action?: { href: string; label: string };
  className?: string;
  children: ReactNode;
}

/** Shared graphite panel frame — consistent radius, hairline border, header. */
export function DashSurface({
  title,
  subtitle,
  icon: Icon,
  action,
  className,
  children,
}: SurfaceProps) {
  return (
    <section
      className={cn(
        "surface-card flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-border bg-bg-surface",
        className,
      )}
    >
      <header className="flex flex-wrap items-start justify-between gap-2 border-b border-border/70 px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-bg-elevated text-text-secondary">
            <Icon className="size-3.5" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold tracking-tight text-text-primary">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 truncate text-[11px] text-text-muted">
                {subtitle}
              </p>
            )}
          </div>
        </div>
        {action && (
          <Link
            href={action.href}
            className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium text-text-secondary transition-colors hover:bg-bg-elevated hover:text-action-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
          >
            {action.label}
            <ArrowUpRight className="size-3" aria-hidden />
          </Link>
        )}
      </header>
      <div className="flex-1 p-4 sm:p-5">{children}</div>
    </section>
  );
}

export function EmptyLine({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-border bg-bg-elevated/50 px-3 py-6 text-center text-xs leading-relaxed text-text-muted">
      {children}
    </p>
  );
}

export function Pill({
  tone = "neutral",
  children,
  className,
}: {
  tone?: Tone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide",
        TONE_SOFT[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function TrendPill({
  trend,
  className,
}: {
  trend: Trend;
  className?: string;
}) {
  const Icon =
    trend === "up" ? TrendingUp : trend === "down" ? TrendingDown : Minus;
  const tone: Tone =
    trend === "up" ? "ok" : trend === "down" ? "danger" : "neutral";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 text-[11px] font-semibold",
        TONE_TEXT[tone],
        className,
      )}
      aria-label={`Trend ${trend}`}
    >
      <Icon className="size-3" aria-hidden />
      {trend === "up" ? "Improving" : trend === "down" ? "Declining" : "Steady"}
    </span>
  );
}

export function MiniProgress({
  pct,
  tone = "neutral",
  className,
}: {
  pct: number;
  tone?: Tone;
  className?: string;
}) {
  const width = Math.max(0, Math.min(100, Number.isFinite(pct) ? pct : 0));
  return (
    <div
      className={cn(
        "h-1.5 w-full overflow-hidden rounded-full bg-bg-elevated",
        className,
      )}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(width)}
    >
      <div
        className={cn(
          "h-full rounded-full transition-[width] duration-700 ease-out",
          TONE_BAR[tone],
        )}
        style={{ width: `${width}%` }}
      />
    </div>
  );
}

export function MetaRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2 text-xs">
      <dt className="text-text-muted">{label}</dt>
      <dd className="font-semibold tabular-nums text-text-primary">{value}</dd>
    </div>
  );
}

export function ActionLink({
  href,
  children,
  className,
}: {
  href: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "inline-flex items-center gap-1 text-[11px] font-medium text-action-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring",
        className,
      )}
    >
      {children}
      <ChevronRight className="size-3" aria-hidden />
    </Link>
  );
}
