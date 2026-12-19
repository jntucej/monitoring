"use client";
// SCAFFOLD:ANALYTICS — Traffic dashboard.
// Regenerate with: node scripts/scaffold-analytics.mjs new traffic --force

import React, { useState, useMemo, useCallback } from "react";
import Link from "next/link";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useAuthStore } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { KpiCard } from "@/components/shared/KpiCard";
import { ChartRenderer, type ChartType, type SeriesDef } from "@/components/admin/shared/ChartRenderer";
import { ChartTypeSwitcher } from "@/components/admin/shared/ChartTypeSwitcher";
import {
  Brain, AlertTriangle, RefreshCw, Activity, TrendingUp, CheckCircle,
  Target, Clock, Download, Sparkles, Zap,
} from "lucide-react";
import {buildForecastSeries, TRAFFIC_CHARTS, type TrafficDataset}  from "@/lib/traffic-analytics";

/* ─── Severity colours ───────────────────────────────────────────────────── */
const SEVERITY_COLORS: Record<string, string> = {
  low: "var(--unit-a)",
  medium: "var(--action-warning)",
  high: "var(--action-warning)",
  critical: "var(--action-danger)",
};


/* ─── Chart card with its own switcher ───────────────────────────────────── */
function ChartCard({
  title, description, chartType, onChartTypeChange,
  series, data, xKey, height = 280, right, stacked,
}: {
  title: string;
  description?: string;
  chartType: ChartType;
  onChartTypeChange: (t: ChartType) => void;
  series: SeriesDef[];
  data: any[];
  xKey: string;
  height?: number;
  right?: React.ReactNode;
  stacked?: boolean;
}) {
  return (
    <Card className="glass-card">
      <CardHeader className="flex flex-row items-start justify-between gap-3 pb-2">
        <div>
          <CardTitle className="text-sm font-semibold">{title}</CardTitle>
          {description && <p className="mt-0.5 text-xs text-text-muted">{description}</p>}
        </div>
        <div className="flex items-center gap-2">
          {right}
          <ChartTypeSwitcher value={chartType} onChange={onChartTypeChange} compact />
        </div>
      </CardHeader>
      <CardContent>
        <WidgetBoundary>
          <ChartRenderer type={chartType} data={data} series={series}
                         xKey={xKey} height={height} stacked={stacked} />
        </WidgetBoundary>
      </CardContent>
    </Card>
  );
}

/* ─── Main ──────────────────────────────────────────────────────────────── */
export function TrafficAnalytics() {
  const token = useAuthStore((s) => s.token);
  const addToast = useUIStore((s) => s.addToast);

  const [dataset, setDataset] = useState<TrafficDataset>({ predictions: [], anomalies: [] });
  const [loading, setLoading] = useState(true);
  const [retraining, setRetraining] = useState(false);
  // Set when the API reports it is not implemented in this environment
  // (HTTP 501 ALLOW_DEMO_ANALYTICS gate). The seed dataset below is then
  // labeled DEMO explicitly so nobody mistakes it for measured traffic.
  const [demoOnly, setDemoOnly] = useState(false);
  const [emptyMessage, setEmptyMessage] = useState<string | null>(null);

  // Hero chart type + per-card types keyed by spec id
  const [heroType, setHeroType] = useState<ChartType>("composed");
  const [cardTypes, setCardTypes] = useState<Record<string, ChartType>>(() => {
    const seed: Record<string, ChartType> = {};
    TRAFFIC_CHARTS.forEach((c) => { seed[c.id] = c.defaultType; });
    return seed;
  });

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch("/api/analytics/traffic", { headers });
      if (res.status === 501) { setDemoOnly(true); throw new Error("demo-only mode"); }
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(
          typeof json.error === "string"
            ? json.error
            : json?.error?.message || `HTTP ${res.status}`,
        );
      }
      const payload = json.data ?? json;
      setEmptyMessage(
        json.empty
          ? String(json.message ?? "No gate events recorded in the trailing 14 days.")
          : null,
      );
      setDataset({
        predictions: payload.predictions ?? [],
        anomalies: payload.anomalies ?? [],
      });
    } catch (err) {
      addToast({
        variant: "error",
        title: "Failed to load traffic",
        message: err instanceof Error ? err.message : "Network error",
      });
      // keep the seed fallback dataset — page stays usable
    } finally {
      setLoading(false);
    }
  }, [token, addToast]);

  const handleRetrain = async () => {
    try {
      setRetraining(true);
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch("/api/analytics/traffic/retrain", { method: "POST", headers });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(
          typeof json.error === "string"
            ? json.error
            : json?.error?.message || `HTTP ${res.status}`,
        );
      }
      addToast({
        variant: "success",
        title: "Traffic refreshed",
        message: String(json.message ?? "Traffic analytics refreshed from source."),
      });
      await fetchData();
    } catch (err) {
      addToast({
        variant: "error",
        title: "Refresh failed",
        message: err instanceof Error ? err.message : "Network error",
      });
    } finally {
      setRetraining(false);
    }
  };

  /* ── Derived ── */
  const forecast = useMemo(() => buildForecastSeries(dataset.predictions), [dataset.predictions]);

  const criticalCount = dataset.anomalies.filter((a) => a.severity === "critical").length;

  const avgConfidence = useMemo(() => {
    if (!dataset.predictions.length) return null;
    const sum = dataset.predictions.reduce((s, p) => {
      const width = p.confidence_interval_high - p.confidence_interval_low;
      return s + (1 - width / Math.max(p.predicted_value, 1)) * 100;
    }, 0);
    return Math.max(0, Math.min(100, Math.round(sum / dataset.predictions.length)));
  }, [dataset.predictions]);

  const nextWindow = useMemo(() => {
    if (!dataset.predictions.length) return "—";
    const future = dataset.predictions
      .map((p) => new Date(p.timestamp).getTime())
      .filter((t) => t > Date.now())
      .sort((a, b) => a - b)[0];
    if (!future) return "No forecast scheduled";
    const diff = Math.round((future - Date.now()) / 60000);
    return diff < 60 ? `in ${diff}m` : `in ${Math.round(diff / 60)}h`;
  }, [dataset.predictions]);

  const exportCsv = () => {
    const rows = [
      ["timestamp", "type", "target", "predicted", "low", "high", "model"],
      ...dataset.predictions.map((p) => [
        p.timestamp, p.type, p.target,
        String(p.predicted_value), String(p.confidence_interval_low),
        String(p.confidence_interval_high), p.model_version,
      ]),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `traffic-predictions-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Show N secondary charts (ctx.charts limits it)
  const visibleCharts = TRAFFIC_CHARTS.slice(0, 4);

  /* ── Render ── */
  return (
    <div className="space-y-6 p-4 md:p-6">
      {demoOnly && (
        <div role="status" className="surface-card bg-amber-500/10 px-4 py-3 text-xs font-medium text-action-warning">
          DEMO DATA — traffic analytics is not enabled in this environment.
          The figures below are a synthetic sample, not measured gate traffic.
          Enable <code className="font-mono">ALLOW_DEMO_ANALYTICS=true</code> or
          point at a live data source to replace them.
        </div>
      )}
      {!demoOnly && emptyMessage && !loading && (
        <div role="status" className="surface-card flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs text-text-muted">
          <span className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-action-warning" />
            {emptyMessage}
          </span>
          <Link href="/admin/gates" className="font-semibold text-action-primary hover:underline">
            Open gate telemetry →
          </Link>
        </div>
      )}
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-6 w-6 items-center justify-center rounded-xl bg-emerald-500/15 text-action-success">
            <Brain className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xl font-semibold text-text-primary">Traffic</p>
            <p className="text-xs text-text-muted">
              Forecasts, confidence intervals, anomaly detection &amp; model metrics
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="offline" className="gap-1">
            <Sparkles className="size-3.5" />
            {dataset.predictions[0]?.model_version ?? "no forecast"}
          </Badge>
          <Link
            href="/admin/gates"
            className="inline-flex items-center rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs font-semibold text-text-primary hover:bg-bg-elevated transition-colors"
          >
            Gate Telemetry
          </Link>
          <Link
            href="/admin/movements"
            className="inline-flex items-center rounded-lg border border-border bg-bg-surface px-2.5 py-1.5 text-xs font-semibold text-text-primary hover:bg-bg-elevated transition-colors"
          >
            Movements
          </Link>
          <Button variant="secondary" size="sm" onClick={exportCsv} disabled={!dataset.predictions.length}>
            <Download className="mr-1.5 h-3.5 w-3.5" /> Export
          </Button>
          <Button variant="secondary" size="sm" onClick={fetchData} disabled={loading}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
          <Button size="sm" onClick={handleRetrain} disabled={retraining || loading}
                  className="bg-action-success hover:bg-action-success">
            <Zap className={`mr-1.5 h-3.5 w-3.5 ${retraining ? "animate-pulse" : ""}`} />
            {retraining ? "Refreshing…" : "Refresh Forecast"}
          </Button>
        </div>
      </div>

      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <KpiCard label="Active Forecasts" value={String(dataset.predictions.length)}
                 sub={`Next: ${nextWindow}`} icon={Activity} tint="var(--action-success)" />
        <KpiCard label="Model Confidence" value={avgConfidence === null ? "—" : `${avgConfidence}%`}
                 sub="Weighted avg interval" icon={Target} tint="var(--action-primary)" />
        <KpiCard label="Anomalies Detected" value={String(dataset.anomalies.length)}
                 sub={`${criticalCount} critical`} icon={AlertTriangle} tint="var(--action-warning)" />
        <KpiCard label="Data Points" value={String(forecast.length)}
                 sub="Last 14 days" icon={Clock} tint="var(--unit-c)" />
      </div>

      {/* Hero chart */}
      <Card className="glass-card overflow-hidden">
        <CardHeader className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <TrendingUp className="h-4 w-4 text-action-success" />
              Demand Forecast — Actual vs Predicted
            </CardTitle>
            <p className="mt-0.5 text-xs text-text-muted">
              Switch between 8 chart types. Confidence band shows lower/upper bounds.
            </p>
          </div>
          <ChartTypeSwitcher value={heroType} onChange={setHeroType} />
        </CardHeader>
        <CardContent>
          <WidgetBoundary>
            <ChartRenderer
              type={heroType}
              data={forecast}
              xKey="date"
              height={340}
              series={[
                { key: "predicted", label: "Predicted", color: "var(--action-success)", type: "area" },
                { key: "actual",    label: "Actual",    color: "var(--action-primary)", type: "line" },
                { key: "high",      label: "Upper CI",  color: "var(--action-warning)", type: "line" },
                { key: "low",       label: "Lower CI",  color: "var(--action-danger)", type: "line" },
              ]}
            />
          </WidgetBoundary>
        </CardContent>
      </Card>

      {/* Secondary charts grid */}
      <div className="grid gap-4 lg:grid-cols-2">
        {visibleCharts.map((spec) => (
          <ChartCard
            key={spec.id}
            title={spec.title}
            description={spec.description}
            chartType={cardTypes[spec.id] ?? spec.defaultType}
            onChartTypeChange={(t) => setCardTypes((prev) => ({ ...prev, [spec.id]: t }))}
            data={spec.build(dataset)}
            xKey={spec.xKey}
            series={spec.series}
            height={spec.height ?? 280}
            stacked={spec.stacked}
          />
        ))}
      </div>

      {/* Anomaly table */}
      <Card className="glass-card">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-4 w-4 text-action-warning" />
            Detected Anomalies
            <Badge variant="offline" className="ml-2">{dataset.anomalies.length}</Badge>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {dataset.anomalies.length === 0 ? (
            <div className="surface-card flex items-center gap-3 p-6 text-sm text-text-muted">
              <CheckCircle className="h-4 w-4 text-action-success" />
              No anomalies detected. All metrics are within expected bounds.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-text-muted">
                    <th className="px-3 py-2">Metric</th>
                    <th className="px-3 py-2">Severity</th>
                    <th className="px-3 py-2 text-right">Actual</th>
                    <th className="px-3 py-2 text-right">Expected</th>
                    <th className="px-3 py-2 text-right">Z-Score</th>
                    <th className="px-3 py-2">Time</th>
                  </tr>
                </thead>
                <tbody>
                  {dataset.anomalies.slice(0, 12).map((a) => (
                    <tr key={a.id} className="border-b border-border/50 transition-colors hover:bg-bg-elevated">
                      <td className="px-3 py-2.5 font-medium text-text-primary">{a.metric}</td>
                      <td className="px-3 py-2.5">
                        <span className="surface-card inline-flex items-center gap-1 px-2 py-0.5 text-xs font-semibold"
                              style={{ background: `${SEVERITY_COLORS[a.severity]}22`, color: SEVERITY_COLORS[a.severity] }}>
                          <span className="size-4 rounded-full" style={{ background: SEVERITY_COLORS[a.severity] }} />
                          {a.severity}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-text-primary">{a.actual_value.toFixed(1)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-text-muted">{a.expected_value.toFixed(1)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">
                        <span className={a.z_score >= 3 ? "font-semibold text-action-danger" : "text-text-primary"}>
                          {a.z_score.toFixed(2)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-xs text-text-muted">
                        {new Date(a.timestamp).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default TrafficAnalytics;
