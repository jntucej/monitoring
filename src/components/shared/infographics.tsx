"use client";

/**
 * infographics.tsx — small, dependency-free visual summaries shared by the
 * role dashboards. These are deliberately read-only: they render a metric,
 * and (when a target is given) turn the whole tile into a navigation control
 * so a chart is never a dead end.
 *
 * Built on the existing RadialGauge / MultiSegmentDonut primitives so there
 * is one chart vocabulary across the app instead of a parallel one.
 */

import React, { type ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  RadialGauge,
  MultiSegmentDonut,
  type DonutSegment,
} from "./AttendanceCharts";

export type Tone = "ok" | "warn" | "danger" | "info" | "neutral";

const TONE_TEXT: Record<Tone, string> = {
  ok: "text-action-success",
  warn: "text-action-warning",
  danger: "text-action-danger",
  info: "text-action-info",
  neutral: "text-text-primary",
};

const TONE_BAR: Record<Tone, string> = {
  ok: "bg-action-success",
  warn: "bg-action-warning",
  danger: "bg-action-danger",
  info: "bg-action-info",
  neutral: "bg-action-primary",
};

function TileFrame({
  href,
  ariaLabel,
  children,
  className,
}: {
  href?: string;
  ariaLabel?: string;
  children: ReactNode;
  className?: string;
}) {
  const body = (
    <div
      className={cn(
        "h-full min-w-0 rounded-xl border border-border bg-bg-surface p-4",
        className,
      )}
    >
      {children}
    </div>
  );
  if (!href) return body;
  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      className="group block h-full rounded-xl transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary"
    >
      {body}
    </Link>
  );
}

/** A radial percentage gauge inside a labelled tile. */
export function RingStat({
  value,
  label,
  sub,
  gatePct,
  condPct,
  tone = "ok",
  href,
  colorHex,
}: {
  value: number;
  label: string;
  sub?: ReactNode;
  /** Policy thresholds rendered as colour bands by RadialGauge. */
  gatePct?: number;
  condPct?: number;
  tone?: Tone;
  href?: string;
  colorHex?: string;
}) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <TileFrame
      href={href}
      ariaLabel={`${label}: ${pct}%${href ? " — open details" : ""}`}
    >
      <div className="flex items-center gap-4">
        <RadialGauge
          pct={pct}
          gatePct={gatePct}
          condPct={condPct}
          colorHex={colorHex}
          size={92}
          strokeWidth={10}
        />
        <div className="min-w-0">
          <p className="text-xs font-medium text-text-muted">{label}</p>
          <p className={cn("mt-0.5 text-sm font-semibold", TONE_TEXT[tone])}>
            {pct}%
          </p>
          {sub != null && (
            <p className="mt-1 text-[11px] leading-snug text-text-muted">{sub}</p>
          )}
          {href && (
            <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-action-primary">
              Open <ChevronRight className="h-3 w-3" />
            </p>
          )}
        </div>
      </div>
    </TileFrame>
  );
}

/** A multi-segment donut with a legend, inside a labelled tile. */
export function DonutStat({
  segments,
  label,
  centerTop,
  centerBottom,
  href,
  sub,
}: {
  segments: DonutSegment[];
  label: string;
  centerTop?: string | number;
  centerBottom?: string;
  href?: string;
  sub?: ReactNode;
}) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  return (
    <TileFrame
      href={href}
      ariaLabel={`${label}${href ? " — open details" : ""}`}
    >
      <p className="text-xs font-medium text-text-muted">{label}</p>
      <div className="mt-2 flex items-center gap-4">
        <MultiSegmentDonut
          segments={segments}
          size={92}
          strokeWidth={11}
          centerTop={centerTop ?? total}
          centerBottom={centerBottom}
        />
        <ul className="min-w-0 flex-1 space-y-1.5">
          {segments.map((s) => (
            <li key={s.label} className="flex items-center gap-2 text-[11px]">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: s.hex }}
                aria-hidden
              />
              <span className="min-w-0 flex-1 truncate text-text-secondary">
                {s.label}
              </span>
              <span className="tabular-nums font-semibold text-text-primary">
                {s.value}
              </span>
            </li>
          ))}
        </ul>
      </div>
      {sub != null && (
        <p className="mt-2 text-[11px] leading-snug text-text-muted">{sub}</p>
      )}
      {href && (
        <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-action-primary">
          Open <ChevronRight className="h-3 w-3" />
        </p>
      )}
    </TileFrame>
  );
}

export interface BarListItem {
  label: string;
  value: number;
  /** Optional display override for the value (e.g. "₹12,000"). */
  display?: string;
  tone?: Tone;
  href?: string;
}

/** Horizontal bar list — each row can be a link into its underlying records. */
export function BarList({
  items,
  label,
  href,
  emptyLabel = "No data yet",
  valueSuffix,
}: {
  items: BarListItem[];
  label: string;
  href?: string;
  emptyLabel?: string;
  valueSuffix?: string;
}) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <TileFrame href={href} ariaLabel={`${label}${href ? " — open details" : ""}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-text-muted">{label}</p>
        {href && (
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-action-primary">
            Open <ChevronRight className="h-3 w-3" />
          </span>
        )}
      </div>
      {items.length === 0 ? (
        <p className="py-4 text-center text-[11px] text-text-muted">{emptyLabel}</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {items.map((item) => {
            const pct = Math.round((item.value / max) * 100);
            const row = (
              <div className="min-w-0">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="min-w-0 truncate text-text-secondary">
                    {item.label}
                  </span>
                  <span className="shrink-0 tabular-nums font-semibold text-text-primary">
                    {item.display ?? `${item.value}${valueSuffix ?? ""}`}
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-bg-elevated">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all",
                      TONE_BAR[item.tone ?? "neutral"],
                    )}
                    style={{ width: `${Math.max(4, pct)}%` }}
                  />
                </div>
              </div>
            );
            return (
              <li key={item.label}>
                {item.href ? (
                  <Link
                    href={item.href}
                    className="block rounded-md px-1 py-0.5 hover:bg-bg-elevated/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary"
                  >
                    {row}
                  </Link>
                ) : (
                  row
                )}
              </li>
            );
          })}
        </ul>
      )}
    </TileFrame>
  );
}

/** A compact inline stat used inside headers. */
export function InlineStat({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: ReactNode;
  tone?: Tone;
}) {
  return (
    <div className="min-w-0">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-text-muted">
        {label}
      </p>
      <p className={cn("text-sm font-semibold tabular-nums", TONE_TEXT[tone])}>
        {value}
      </p>
    </div>
  );
}
