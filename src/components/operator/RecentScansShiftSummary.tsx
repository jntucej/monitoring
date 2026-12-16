"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  AlertTriangle,
  FileDown,
  RefreshCw,
  ArrowDownLeft,
  ArrowUpRight,
} from "lucide-react";
import { useExport } from "@/hooks/useExport";
import { DeltaBadge } from "@/components/shared/DeltaBadge";
import { EmptyState } from "@/components/shared/EmptyState";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { Skeleton } from "@/components/ui/skeleton";
import { getAuthHeaders, cn } from "@/lib/utils";
import { ToggleGroup, ToggleButton } from "@/components/ui/toggle";

// ── Types ─────────────────────────────────────────────────────────────────

interface RecentScansSummaryPayload {
  data: {
    period: string;
    range: { from: string; to: string };
    summary: {
      entries: number;
      exits: number;
      total: number;
      prevTotal: number;
      delta: number;
    };
    hourly: Array<{ hour: number; entries: number; exits: number }>;
    perGate: Array<{ gate: string; entries: number; exits: number; total: number }>;
  };
}

type PeriodKey = "today" | "this-week" | "last-week";

const PERIODS: Array<{ key: PeriodKey; label: string }> = [
  { key: "today", label: "Today" },
  { key: "this-week", label: "This week" },
  { key: "last-week", label: "Last week" },
];

// ── Component ─────────────────────────────────────────────────────────────

export function RecentScansShiftSummary() {
  const { exportCSV } = useExport();
  const [period, setPeriod] = useState<PeriodKey>("today");
  const [data, setData] = useState<RecentScansSummaryPayload["data"] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/operator/recent-scans/summary?period=${period}`, {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      const body = await res.json().catch(() => null);
      if (!res.ok || body?.data == null) throw new Error(body?.message ?? "Failed to load");
      setData(body.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleExport = () => {
    if (!data) return;
    exportCSV(
      data.perGate.map((g) => ({ gate: g.gate, entries: g.entries, exits: g.exits, total: g.total })),
      [
        { key: "gate", header: "Gate" },
        { key: "entries", header: "Entries" },
        { key: "exits", header: "Exits" },
        { key: "total", header: "Total" },
      ],
      `shift_summary_${data.period.replace(/\s/g, "_")}.csv`
    );
  };

  const s = data?.summary;
  const maxHourly = Math.max(1, ...(data?.hourly.map((h) => h.entries + h.exits) ?? [0]));

  return (
    <WidgetBoundary name="RecentScansShiftSummary" resetKey={period}>
      <div className="space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-action-primary shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-text-primary">Shift Summary</h2>
              <p className="text-xs text-text-muted">Entries / exits per hour &amp; gate</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              disabled={!data}
              className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border border-border bg-bg-surface px-2 text-xs text-text-secondary hover:bg-bg-elevated disabled:opacity-40"
            >
              <FileDown className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void load()}
              className="surface-card inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-text-secondary hover:bg-bg-elevated"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Period toggle */}
        <ToggleGroup
          value={period}
          onValueChange={(val) => {
            if (val) setPeriod(val as PeriodKey);
          }}
          className="p-0.5 gap-0.5"
        >
          {PERIODS.map(({ key, label }) => (
            <ToggleButton
              key={key}
              value={key}
              className={cn(
                "min-h-9 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                period === key ? "bg-action-primary text-white" : "text-text-secondary hover:bg-bg-elevated"
              )}
            >
              {label}
            </ToggleButton>
          ))}
        </ToggleGroup>

        {/* Loading */}
        {loading && !data && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-14 rounded-xl" />
              ))}
            </div>
            <Skeleton className="h-24 rounded-xl" />
          </div>
        )}

        {/* Error */}
        {error && !loading && (
          <div className="rounded-xl border border-action-danger/25 bg-action-danger/10 p-4 text-sm text-action-danger">
            <AlertTriangle className="h-4 w-4 inline mr-1" /> {error}
            <button type="button" onClick={() => void load()} className="ml-2 underline">Retry</button>
          </div>
        )}

        {/* Data */}
        {s && !loading && (
          <>
            {/* KPI */}
            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-3">
              <div className="rounded-xl border border-action-success/20 bg-action-success/5 p-4">
                <div className="flex items-center gap-1 text-xs text-text-muted">
                  <ArrowDownLeft className="h-3.5 w-3.5 text-action-success" /> Entries
                </div>
                <p className="text-2xl font-bold text-action-success tabular-nums mt-1">{s.entries}</p>
              </div>
              <div className="rounded-xl border border-action-danger/20 bg-action-danger/5 p-4">
                <div className="flex items-center gap-1 text-xs text-text-muted">
                  <ArrowUpRight className="h-3.5 w-3.5 text-action-danger" /> Exits
                </div>
                <p className="text-2xl font-bold text-action-danger tabular-nums mt-1">{s.exits}</p>
              </div>
              <div className="rounded-xl border border-border bg-bg-elevated p-4">
                <p className="text-xs text-text-muted">Total</p>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="text-2xl font-bold text-text-primary tabular-nums">{s.total}</span>
                  {s.prevTotal > 0 && <DeltaBadge value={s.total} reference={s.prevTotal} label="" />}
                </div>
              </div>
            </div>

            {/* Hourly bar chart */}
            {data && data.hourly.length > 0 && (
              <div className="rounded-xl border border-border bg-bg-elevated p-4">
                <p className="text-xs font-medium text-text-muted mb-3">By hour</p>
                <div className="flex items-end gap-1 h-28">
                  {data.hourly.map((h) => {
                    const total = h.entries + h.exits;
                    const pct = (total / maxHourly) * 100;
                    return (
                      <div key={h.hour} className="flex-1 flex flex-col items-center gap-0.5 min-w-0" title={`${h.hour}:00 — ${h.entries} in, ${h.exits} out`}>
                        <div className="w-full flex flex-col justify-end h-20 rounded-t-sm overflow-hidden bg-bg-surface">
                          <div style={{ height: `${(h.exits / maxHourly) * 100}%` }} className="bg-action-danger/70 w-full" />
                          <div style={{ height: `${(h.entries / maxHourly) * 100}%` }} className="bg-action-success/70 w-full" />
                        </div>
                        <span className="text-[9px] text-text-muted tabular-nums">{h.hour}</span>
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center gap-3 mt-2 text-xs">
                  <span className="inline-flex items-center gap-1 text-action-success"><span className="size-2 rounded-full bg-action-success/70" /> In</span>
                  <span className="inline-flex items-center gap-1 text-action-danger"><span className="size-2 rounded-full bg-action-danger/70" /> Out</span>
                </div>
              </div>
            )}

            {/* Per-gate */}
            {data && data.perGate.length > 0 && (
              <div>
                <p className="text-xs font-medium text-text-muted mb-2">By gate</p>
                <div className="space-y-1.5">
                  {data.perGate.map((g) => (
                    <div
                      key={g.gate}
                      className="flex items-center justify-between rounded-lg bg-bg-elevated border border-border px-3 py-2 text-xs"
                    >
                      <span className="font-medium text-text-primary">{g.gate}</span>
                      <div className="flex items-center gap-3 tabular-nums">
                        <span className="text-action-success">{g.entries} in</span>
                        <span className="text-action-danger">{g.exits} out</span>
                        <span className="font-semibold text-text-primary">{g.total}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {s.total === 0 && <EmptyState title="No scans in this period" />}
          </>
        )}
      </div>
    </WidgetBoundary>
  );
}

export default RecentScansShiftSummary;
