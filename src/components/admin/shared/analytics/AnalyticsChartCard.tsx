"use client";

import React, { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import {
  ChartRenderer,
  CHART_PALETTE,
  type ChartType,
  type SeriesDef,
} from "@/components/admin/shared/ChartRenderer";
import { ChartTypeSwitcher } from "@/components/admin/shared/ChartTypeSwitcher";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge, type BadgeVariant } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface AnalyticsChartCardProps {
  /** Initial chart type */
  type?: ChartType;
  /** Dashboard label shown in the card header */
  label: string;
  /** The main value shown prominently */
  value: string | number;
  /** Optional descriptive hint */
  hint?: string;
  /** Link destination when clicked */
  href: string;
  /** Optional Lucide icon for the header */
  icon?: React.ComponentType<{ className?: string }>;
  /** Chart dataset */
  data: Array<Record<string, unknown>>;
  /** Series definitions for ChartRenderer */
  series?: SeriesDef[];
  /** X-axis / category key */
  xKey?: string;
  /** Optional custom height in pixels */
  height?: number;
  /** Optional badge variant */
  badgeVariant?: BadgeVariant;
  /** Optional badge text (defaults to active chart type) */
  badgeLabel?: string;
  /** Show interactive chart type switcher (default true) */
  showTypeSwitcher?: boolean;
  /** Subset of chart types shown in the switcher */
  allowedTypes?: ChartType[];
  /** Stack multi-series bars/areas */
  stacked?: boolean;
  className?: string;
}

export function AnalyticsChartCard({
  type = "line",
  label,
  value,
  hint,
  href,
  icon: Icon,
  data,
  series,
  xKey = "label",
  height = 180,
  badgeVariant = "entry",
  badgeLabel,
  showTypeSwitcher = true,
  allowedTypes = ["line", "area", "bar", "pie"],
  stacked = false,
  className,
}: AnalyticsChartCardProps) {
  const [chartType, setChartType] = useState<ChartType>(type);

  useEffect(() => {
    setChartType(type);
  }, [type]);

  const resolvedSeries: SeriesDef[] =
    series && series.length > 0
      ? series
      : [{ key: "value", label, color: CHART_PALETTE[0] }];

  const formattedValue =
    typeof value === "number" ? value.toLocaleString("en-IN") : value;

  const switcherTypes = allowedTypes.includes(chartType)
    ? allowedTypes
    : [...allowedTypes, chartType];

  return (
    <Card className={cn("surface-card flex flex-col justify-between p-4 sm:p-5 min-w-0", className)}>
      <CardHeader className="mb-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {Icon && (
              <span className="p-1.5 rounded-lg bg-emerald-500/10 text-action-success shrink-0">
                <Icon className="h-4 w-4" />
              </span>
            )}
            <CardTitle className="text-sm font-semibold text-text-primary truncate">
              {label}
            </CardTitle>
          </div>
          <Badge variant={badgeVariant} dot={false} className="shrink-0">
            {badgeLabel ?? chartType.toUpperCase()}
          </Badge>
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-2xl font-black tracking-tight text-text-primary tabular-nums">
              {formattedValue}
            </span>
            {hint && <span className="text-xs text-text-muted truncate">{hint}</span>}
          </div>
          {showTypeSwitcher && (
            <ChartTypeSwitcher
              value={chartType}
              onChange={setChartType}
              types={switcherTypes}
              compact
            />
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-0 min-w-0 flex-1">
        {data.length > 0 ? (
          <div className="w-full min-w-0" style={{ minHeight: height }}>
            <ChartRenderer
              type={chartType}
              data={data}
              series={resolvedSeries}
              xKey={xKey}
              height={height}
              stacked={stacked}
            />
          </div>
        ) : (
          <div
            className="flex items-center justify-center rounded-lg border border-dashed border-border text-xs text-text-muted"
            style={{ height }}
          >
            No telemetry points yet
          </div>
        )}
      </CardContent>

      <div className="mt-3 pt-3 border-t border-border flex items-center justify-between gap-2">
        <span className="text-[11px] text-text-muted tabular-nums">
          {data.length} {data.length === 1 ? "point" : "points"}
        </span>
        <Link
          href={href}
          className="inline-flex items-center gap-1 text-xs font-medium text-action-primary hover:underline"
        >
          Open {label}
          <ChevronRight className="h-3.5 w-3.5 shrink-0" />
        </Link>
      </div>
    </Card>
  );
}

export default AnalyticsChartCard;
