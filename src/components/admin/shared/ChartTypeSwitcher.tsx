"use client";
// src/components/shared/ChartTypeSwitcher.tsx
// SCAFFOLD:CHART — 8-type toggle. Idempotent: regenerate with --force.

import React from "react";
import {
  LineChart as LineChartIcon, BarChart3, PieChart as PieChartIcon,
  Radar as RadarIcon, ScatterChart as ScatterIcon, AreaChart as AreaChartIcon,
  Gauge, Layers,
} from "lucide-react";
import type { ChartType } from "./ChartRenderer";

export const CHART_TYPE_OPTIONS: { id: ChartType; label: string; icon: React.ElementType }[] = [
  { id: "line",     label: "Line",     icon: LineChartIcon },
  { id: "area",     label: "Area",     icon: AreaChartIcon },
  { id: "bar",      label: "Bar",      icon: BarChart3 },
  { id: "composed", label: "Composed", icon: Layers },
  { id: "radar",    label: "Radar",    icon: RadarIcon },
  { id: "scatter",  label: "Scatter",  icon: ScatterIcon },
  { id: "pie",      label: "Pie",      icon: PieChartIcon },
  { id: "radial",   label: "Radial",   icon: Gauge },
];

export function ChartTypeSwitcher({
  value, onChange, compact = false, types,
}: {
  value: ChartType;
  onChange: (t: ChartType) => void;
  compact?: boolean;
  types?: ChartType[];
}) {
  const options = types && types.length > 0
    ? CHART_TYPE_OPTIONS.filter((c) => types.includes(c.id))
    : CHART_TYPE_OPTIONS;

  return (
    <div className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-border bg-bg-elevated/60 p-0.5">
      {options.map((c) => {
        const Icon = c.icon;
        const active = value === c.id;
        return (
          <button
            key={c.id}
            type="button"
            onClick={() => onChange(c.id)}
            title={c.label}
            aria-label={`Switch chart to ${c.label}`}
            aria-pressed={active}
            className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-all ${
              active
                ? "bg-bg-surface text-action-success shadow-sm"
                : "text-text-muted hover:bg-bg-surface/60 hover:text-text-primary"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {!compact && <span>{c.label}</span>}
          </button>
        );
      })}
    </div>
  );
}

export default ChartTypeSwitcher;
