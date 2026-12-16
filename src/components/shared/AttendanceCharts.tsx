"use client";

import type { CSSProperties } from "react";

// ─────────────────────────────────────────────────────────────────────────────
// RadialGauge + MultiSegmentDonut — shared SVG chart primitives.
// Zero-dependency, catalog-driven: pass thresholds (gatePct, condPct) as
// props from the consumer so nothing is hardcoded in the chart.
// ─────────────────────────────────────────────────────────────────────────────

export function RadialGauge({
  pct,
  gatePct,
  condPct,
  colorHex = "var(--action-primary, #111827)",
  size = 104,
  strokeWidth = 11,
  label,
  subLabel,
}: {
  pct: number;
  gatePct?: number;
  condPct?: number;
  colorHex?: string;
  size?: number;
  strokeWidth?: number;
  label?: string;
  subLabel?: string;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, pct));
  const offset = circumference - (clamped / 100) * circumference;

  const tone =
    gatePct != null && clamped < gatePct ? "text-action-danger" :
    condPct != null && clamped < condPct ? "text-action-warning" :
    "text-action-success";

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size } as CSSProperties}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="var(--bg-elevated, #F9FAFB)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke={colorHex}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-500"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={`text-lg font-extrabold font-mono tabular-nums leading-none ${tone}`}>
          {label ?? `${pct}%`}
        </span>
        {subLabel ? (
          <span className="text-[9px] font-bold uppercase text-text-muted mt-1">
            {subLabel}
          </span>
        ) : gatePct != null ? (
          <span className="text-[9px] font-bold uppercase text-text-muted mt-1">
            Gate {gatePct}%
          </span>
        ) : null}
      </div>
    </div>
  );
}

export interface DonutSegment {
  label: string;
  value: number;
  hex: string;
}

export function MultiSegmentDonut({
  segments,
  size = 104,
  strokeWidth = 12,
  centerTop,
  centerBottom,
}: {
  segments: DonutSegment[];
  size?: number;
  strokeWidth?: number;
  centerTop?: string | number;
  centerBottom?: string;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const total = segments.reduce((sum, s) => sum + s.value, 0) || 1;
  let accumulated = 0;

  return (
    <div
      className="relative inline-flex items-center justify-center shrink-0"
      style={{ width: size, height: size } as CSSProperties}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke="var(--bg-elevated, #F9FAFB)"
          strokeWidth={strokeWidth}
        />
        {segments.map((seg, idx) => {
          if (seg.value <= 0) return null;
          const dashLength = (seg.value / total) * circumference;
          const dashOffset = -accumulated;
          accumulated += dashLength;
          return (
            <circle
              key={idx}
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="transparent"
              stroke={seg.hex}
              strokeWidth={strokeWidth}
              strokeDasharray={`${dashLength} ${circumference}`}
              strokeDashoffset={dashOffset}
              className="transition-all duration-300"
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
        <span className="text-base font-extrabold font-mono tabular-nums text-text-primary leading-none">
          {centerTop}
        </span>
        {centerBottom ? (
          <span className="text-[9px] font-bold uppercase tracking-wider text-text-muted mt-1">
            {centerBottom}
          </span>
        ) : null}
      </div>
    </div>
  );
}
