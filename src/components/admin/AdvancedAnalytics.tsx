"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  PlayCircle, Save, Trash2, Download, FileJson, Plus, X, RefreshCw,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, type SelectOption } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { getAuthHeaders } from "@/lib/utils";
import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer,
  Tooltip as ReTooltip, XAxis, YAxis,
} from "recharts";

/**
 * Advanced Analytics — configurable report builder (3.10).
 *
 * Everything is real:
 *  - Datasets/fields come from the server whitelist
 *    (GET /api/admin/analytics/report?registry) — a free-text table name is
 *    never accepted.
 *  - "Run report" executes one parameterized query server-side
 *    (POST /api/admin/analytics/report) with caps (range ≤366d, ≤500 groups).
 *  - Saved reports persist their full spec in saved_report_definitions and
 *    the run route executes that spec (legacy CSV fallback when no spec).
 *  - Exports are the actual result rows (CSV/JSON), never placeholders.
 */

interface DatasetField {
  field: string;
  label: string;
  kind: "text" | "number" | "date" | "boolean" | "uuid";
}
interface DatasetDef {
  key: string;
  label: string;
  table: string;
  dateField: string;
  fields: DatasetField[];
}
interface Metric { field: string; agg: string; label?: string; }
export interface Filter { field: string; op: string; value?: string | string[]; value2?: string; }
interface Spec {
  dataset: string;
  metrics: Metric[];
  groupBy: string[];
  filters: Filter[];
  rangeDays: number;
  limit: number;
}
interface ChartData {
  xKey: string;
  series: Array<{ key: string; label: string }>;
  data: Array<Record<string, unknown>>;
}
interface RunResult {
  result: { rows: Array<Record<string, unknown>>; rowCount: number; executedAt: string };
  chart: ChartData;
}

const AGG_OPTIONS: SelectOption[] = [
  { value: "count", label: "count" },
  { value: "distinct", label: "distinct count" },
  { value: "sum", label: "sum" },
  { value: "avg", label: "avg" },
  { value: "min", label: "min" },
  { value: "max", label: "max" },
];
const OPS: SelectOption[] = [
  { value: "eq", label: "equals" },
  { value: "neq", label: "not equals" },
  { value: "contains", label: "contains" },
  { value: "starts_with", label: "starts with" },
  { value: "gt", label: "greater than" },
  { value: "lt", label: "less than" },
  { value: "between", label: "between" },
  { value: "in", label: "in list (comma-separated)" },
  { value: "empty", label: "is empty" },
  { value: "not_empty", label: "is not empty" },
];
const BUCKETS: SelectOption[] = [
  { value: "day", label: "by day" },
  { value: "week", label: "by week" },
  { value: "month", label: "by month" },
  { value: "year", label: "by year" },
];

export function AdvancedAnalytics() {
  const { addToast } = useToast();

  const [datasets, setDatasets] = useState<DatasetDef[]>([]);
  const [datasetKey, setDatasetKey] = useState("gate_events");
  const [metrics, setMetrics] = useState<Array<{ field: string; agg: string; label: string }>>([{ field: "direction", agg: "count", label: "" }]);
  const [groupBy, setGroupBy] = useState<Array<{ expr: string; dateField: string; bucket: string }>>([]);
  const [filters, setFilters] = useState<Filter[]>([]);
  const [rangeDays, setRangeDays] = useState(30);
  const [chartType, setChartType] = useState<"bar" | "line">("bar");

  const [running, setRunning] = useState(false);
  const [run, setRun] = useState<RunResult | null>(null);
  const [runError, setRunError] = useState<string | null>(null);

  const [saved, setSaved] = useState<Array<{ id: string; name: string; query_json?: unknown; last_run?: string }>>([]);
  const [reportName, setReportName] = useState("");
  const [legacyRun, setLegacyRun] = useState<{ message?: string; csv?: string; rowCount?: number; reportName?: string } | null>(null);

  const dataset = datasets.find((d) => d.key === datasetKey) ?? null;

  const loadRegistry = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/analytics/report", { headers: getAuthHeaders() });
      const body = await res.json();
      if (res.ok && body?.success && Array.isArray(body.data?.datasets)) setDatasets(body.data.datasets);
    } catch (e) {
      addToast({ variant: "error", title: "Dataset registry unavailable", message: e instanceof Error ? e.message : String(e) });
    }
  }, [addToast]);

  const loadSaved = useCallback(async () => {
    try {
      const res = await fetch("/api/analytics/reports", { headers: getAuthHeaders() });
      const body = await res.json();
      if (res.ok && body?.success && Array.isArray(body.data)) setSaved(body.data);
    } catch { /* saved list is optional */ }
  }, []);

  useEffect(() => {
    void loadRegistry();
    void loadSaved();
  }, [loadRegistry, loadSaved]);

  const numericFields = useMemo(
    () => (dataset ? dataset.fields.filter((f) => f.kind === "number") : []),
    [dataset],
  );

  const buildSpec = (): Spec => ({
    dataset: datasetKey,
    metrics: metrics.filter((m) => m.field).map((m) => ({ field: m.field, agg: m.agg, label: m.label || undefined })),
    groupBy: groupBy.map((g) => (g.dateField ? `date:${g.dateField}:${g.bucket}` : g.expr)),
    filters: filters.map((f) => ({
      field: f.field,
      op: f.op,
      value: f.op === "between"
        ? f.value
        : f.op === "in"
          ? typeof f.value === "string"
            ? f.value.split(",").map((s) => s.trim()).filter(Boolean)
            : f.value
          : f.value,
      value2: f.op === "between" ? f.value2 : undefined,
    })),
    rangeDays,
    limit: 200,
  });

  const runReport = async () => {
    setRunning(true);
    setRunError(null);
    setLegacyRun(null);
    try {
      const res = await fetch("/api/admin/analytics/report", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ spec: buildSpec() }),
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success) {
        setRun(body.data as RunResult);
        addToast({ variant: "success", title: "Report executed", message: `${body.data.result.rowCount} group(s) from ${dataset?.label ?? datasetKey}.` });
      } else {
        setRun(null);
        setRunError(`${body?.error?.code ?? "ERROR"}: ${body?.error?.message ?? `HTTP ${res.status}`}`);
      }
    } catch (e) {
      setRun(null);
      setRunError(e instanceof Error ? e.message : "Network error");
    } finally {
      setRunning(false);
    }
  };

  const saveReport = async () => {
    if (!reportName.trim()) {
      addToast({ variant: "error", title: "Name the report first", message: "A name is required to save." });
      return;
    }
    const res = await fetch("/api/analytics/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json", ...getAuthHeaders() },
      body: JSON.stringify({ name: reportName.trim(), queryJson: buildSpec() }),
    });
    const body = await res.json().catch(() => null);
    if (res.ok && body?.success) {
      addToast({ variant: "success", title: "Report saved", message: `"${reportName.trim()}" can now be re-run from the saved list.` });
      setReportName("");
      void loadSaved();
    } else {
      addToast({ variant: "error", title: "Save failed", message: body?.error?.message ?? `HTTP ${res.status}` });
    }
  };

  const runSaved = async (id: string) => {
    setRunning(true);
    setLegacyRun(null);
    setRun(null);
    setRunError(null);
    try {
      const res = await fetch(`/api/analytics/reports/${encodeURIComponent(id)}/run`, {
        method: "POST",
        headers: getAuthHeaders(),
      });
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success) {
        const d = body.data;
        if (d.chart && d.table) {
          setRun({
            result: { rows: d.table.rows, rowCount: d.rowCount, executedAt: d.executedAt },
            chart: d.chart,
          });
        } else {
          setLegacyRun(d);
        }
        addToast({ variant: "success", title: "Saved report executed", message: d.message ?? `${d.rowCount} row(s).` });
      } else {
        setRunError(`${body?.error?.code ?? "ERROR"}: ${body?.error?.message ?? `HTTP ${res.status}`}`);
      }
    } catch (e) {
      setRunError(e instanceof Error ? e.message : "Network error");
    } finally {
      setRunning(false);
    }
  };

  const deleteSaved = async (id: string) => {
    const res = await fetch(`/api/analytics/reports/${encodeURIComponent(id)}`, { method: "DELETE", headers: getAuthHeaders() });
    if (res.ok) {
      setSaved((s) => s.filter((r) => r.id !== id));
      addToast({ variant: "success", title: "Report deleted", message: "The saved report was removed." });
    } else {
      addToast({ variant: "error", title: "Delete failed", message: `HTTP ${res.status}` });
    }
  };

  const exportResult = (format: "csv" | "json") => {
    const source = legacyRun?.csv
      ? { csv: legacyRun.csv, name: `${legacyRun.reportName ?? "report"}` }
      : run
        ? {
            csv: toCsv(run),
            json: JSON.stringify({ dataset: datasetKey, executedAt: run.result.executedAt, rows: run.result.rows }, null, 2),
            name: `${datasetKey}-report`,
          }
        : null;
    if (!source) return;
    let blob: Blob;
    let ext = format;
    if (format === "csv") {
      blob = new Blob([source.csv ?? ""], { type: "text/csv" });
    } else {
      blob = new Blob([source.json ?? source.csv ?? ""], { type: "application/json" });
      ext = "json";
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${source.name}-${new Date().toISOString().slice(0, 10)}.${ext}`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  function toCsv(r: RunResult): string {
    const cols = [r.chart.xKey, ...r.chart.series.map((s) => s.label)];
    const lines = [cols.join(",")];
    for (const row of r.result.rows) {
      lines.push([row[r.chart.xKey], ...r.chart.series.map((s) => row[s.key])].map((v) => JSON.stringify(v ?? "")).join(","));
    }
    return lines.join("\n");
  }

  const seriesColors = ["#3b82f6", "#ef4444", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899"];

  return (
    <div className="space-y-4">
      {/* Builder */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <h3 className="text-base font-bold text-text-primary flex items-center gap-2">
            <RefreshCw className="size-4 text-action-primary" /> Report builder
          </h3>
          <div className="flex items-center gap-2">
            <Select
              options={[{ value: "30", label: "Last 30 days" }, { value: "90", label: "Last 90 days" }, { value: "180", label: "Last 180 days" }, { value: "365", label: "Last 12 months" }]}
              value={String(rangeDays)}
              onChange={(v) => setRangeDays(Number(v) || 30)}
            />
            <Button variant="primary" size="sm" onClick={runReport} disabled={running || metrics.every((m) => !m.field)}>
              <PlayCircle className="size-4" /> {running ? "Running…" : "Run report"}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Dataset + fields */}
          <div className="space-y-3">
            <label className="text-xs font-semibold text-text-muted block">
              Dataset (server whitelist — no free-text table names)
              <Select
                options={datasets.map((d) => ({ value: d.key, label: `${d.label} (${d.table})` }))}
                value={datasetKey}
                onChange={(v) => {
                  setDatasetKey(v);
                  setMetrics([{ field: "", agg: "count", label: "" }]);
                  setGroupBy([]);
                  setFilters([]);
                }}
              />
            </label>

            <div>
              <p className="text-xs font-semibold text-text-muted mb-1.5">Metrics</p>
              <div className="space-y-2">
                {metrics.map((m, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-1.5">
                    <Select
                      className="flex-1 min-w-28"
                      options={[{ value: "", label: "— field —" }, ...(dataset?.fields.map((f) => ({ value: f.field, label: f.label })) ?? [])]}
                      value={m.field}
                      onChange={(v) => setMetrics((ms) => ms.map((x, xi) => (xi === i ? { ...x, field: v } : x)))}
                    />
                    <Select
                      options={AGG_OPTIONS}
                      value={m.agg}
                      onChange={(v) => setMetrics((ms) => ms.map((x, xi) => (xi === i ? { ...x, agg: v } : x)))}
                    />
                    {numericFields.length === 0 && m.agg !== "count" && m.agg !== "distinct" ? (
                      <span className="text-[10px] text-action-warning">{m.agg} needs a numeric field</span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setMetrics((ms) => ms.filter((_, xi) => xi !== i))}
                      disabled={metrics.length === 1}
                      className="text-text-muted hover:text-action-danger disabled:opacity-40"
                      aria-label="Remove metric"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                ))}
                <Button variant="ghost" size="sm" onClick={() => setMetrics((ms) => [...ms, { field: "", agg: "count", label: "" }])}>
                  <Plus className="size-3.5" /> Add metric
                </Button>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-text-muted mb-1.5">Group by (max 4)</p>
              <div className="space-y-2">
                {groupBy.map((g, i) => (
                  <div key={i} className="flex flex-wrap items-center gap-1.5">
                    <Select
                      className="flex-1 min-w-28"
                      options={[
                        { value: "", label: "— field —" },
                        ...(dataset?.fields.map((f) => ({ value: f.field, label: f.label })) ?? []),
                      ]}
                      value={g.expr}
                      onChange={(v) => setGroupBy((gs) => gs.map((x, xi) => (xi === i ? { ...x, expr: v } : x)))}
                    />
                    <Select
                      options={[
                        { value: "", label: "value" },
                        ...(dataset ? dataset.fields.filter((f) => f.kind === "date").map((f) => ({ value: f.field, label: `date of ${f.label.toLowerCase()}` })) : []),
                      ]}
                      value={g.dateField}
                      onChange={(v) => setGroupBy((gs) => gs.map((x, xi) => (xi === i ? { ...x, dateField: v } : x)))}
                    />
                    {g.dateField && (
                      <Select options={BUCKETS} value={g.bucket} onChange={(v) => setGroupBy((gs) => gs.map((x, xi) => (xi === i ? { ...x, bucket: v } : x)))} />
                    )}
                    <button type="button" onClick={() => setGroupBy((gs) => gs.filter((_, xi) => xi !== i))} className="text-text-muted hover:text-action-danger" aria-label="Remove group">
                      <X className="size-4" />
                    </button>
                  </div>
                ))}
                {groupBy.length < 4 && (
                  <Button variant="ghost" size="sm" onClick={() => setGroupBy((gs) => [...gs, { expr: "", dateField: "", bucket: "day" }])}>
                    <Plus className="size-3.5" /> Add grouping
                  </Button>
                )}
                <p className="text-[10px] text-text-muted">
                  Leave both empty and pick a field for a plain group; pick a date field to bucket by day/week/month/year.
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-text-muted mb-1.5">Filters</p>
              <div className="space-y-2">
                {filters.map((f, i) => (
                  <div key={i} className="grid grid-cols-1 sm:grid-cols-4 gap-1.5">
                    <Select
                      options={[{ value: "", label: "— field —" }, ...(dataset?.fields.map((fld) => ({ value: fld.field, label: fld.label })) ?? [])]}
                      value={f.field}
                      onChange={(v) => setFilters((fs) => fs.map((x, xi) => (xi === i ? { ...x, field: v } : x)))}
                    />
                    <Select options={OPS} value={f.op} onChange={(v) => setFilters((fs) => fs.map((x, xi) => (xi === i ? { ...x, op: v } : x)))} />
                    <Input
                      value={f.value ?? ""}
                      onChange={(e) => setFilters((fs) => fs.map((x, xi) => (xi === i ? { ...x, value: e.target.value } : x)))}
                      placeholder={f.op === "between" ? "from" : "value"}
                    />
                    {f.op === "between" ? (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-text-muted">to</span>
                        <Input
                          value={f.value2 ?? ""}
                          onChange={(e) => setFilters((fs) => fs.map((x, xi) => (xi === i ? { ...x, value2: e.target.value } : x)))}
                          placeholder="to"
                        />
                      </div>
                    ) : (
                      <button type="button" onClick={() => setFilters((fs) => fs.filter((_, xi) => xi !== i))} className="text-text-muted hover:text-action-danger justify-self-end" aria-label="Remove filter">
                        <X className="size-4" />
                      </button>
                    )}
                  </div>
                ))}
                {filters.length === 0 && (
                  <p className="text-[11px] text-text-muted">
                    No filters — the report covers the full date window. Dates use the dataset&rsquo;s primary field.
                  </p>
                )}
                {filters.length < 6 && (
                  <Button variant="ghost" size="sm" onClick={() => setFilters((fs) => [...fs, { field: "", op: "eq" }])}>
                    <Plus className="size-3.5" /> Add filter
                  </Button>
                )}
              </div>
            </div>
          </div>

          {/* Save + saved reports */}
          <div className="space-y-3">
            <div className="rounded-lg border border-border bg-bg-surface p-3">
              <p className="text-xs font-semibold text-text-muted mb-1.5">Save this report</p>
              <div className="flex items-center gap-2">
                <Input value={reportName} onChange={(e) => setReportName(e.target.value)} placeholder="e.g. Weekly gate traffic by gate" className="flex-1" />
                <Button variant="secondary" size="sm" onClick={saveReport}>
                  <Save className="size-4" /> Save
                </Button>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-bg-surface p-3">
              <p className="text-xs font-semibold text-text-muted mb-2">Saved reports ({saved.length})</p>
              {saved.length === 0 ? (
                <p className="text-[11px] text-text-muted">Nothing saved yet. Build a report and save it.</p>
              ) : (
                <ul className="divide-y divide-border max-h-64 overflow-y-auto">
                  {saved.map((r) => (
                    <li key={r.id} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-text-primary truncate">{r.name}</p>
                        <p className="text-[10px] text-text-muted">
                          {r.last_run ? `last run ${new Date(r.last_run).toLocaleString("en-IN")}` : "never run"}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <Button variant="icon" size="sm" onClick={() => runSaved(r.id)} aria-label={`Run ${r.name}`} disabled={running}>
                          <PlayCircle className="size-3.5" />
                        </Button>
                        <Button variant="icon" size="sm" onClick={() => deleteSaved(r.id)} aria-label={`Delete ${r.name}`}>
                          <Trash2 className="size-3.5 text-action-danger" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      </Card>

      {/* Errors */}
      {runError && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-action-danger flex items-start gap-2">
          <X className="size-4 shrink-0 mt-0.5" />
          <span>{runError}</span>
        </div>
      )}

      {/* Result chart */}
      {run && (
        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-text-primary">Result — {run.result.rowCount} group(s)</h3>
              <p className="text-[11px] text-text-muted">executed {new Date(run.result.executedAt).toLocaleString("en-IN")} · {dataset?.label}</p>
            </div>
            <div className="flex items-center gap-2">
              <Select
                options={[{ value: "bar", label: "Bar" }, { value: "line", label: "Line" }]}
                value={chartType}
                onChange={(v) => setChartType(v as "bar" | "line")}
              />
              <Button variant="ghost" size="sm" onClick={() => exportResult("csv")}><Download className="size-3.5" /> CSV</Button>
              <Button variant="ghost" size="sm" onClick={() => exportResult("json")}><FileJson className="size-3.5" /> JSON</Button>
            </div>
          </div>

          {run.result.rowCount === 0 ? (
            <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-text-muted">
              No rows in this window. Widen the range or relax the filters.
            </div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                {chartType === "line" ? (
                  <LineChart data={run.chart.data}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border, #333)" />
                    <XAxis dataKey={run.chart.xKey} tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <ReTooltip />
                    {run.chart.series.map((s, i) => (
                      <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={seriesColors[i % seriesColors.length]} dot={false} />
                    ))}
                  </LineChart>
                ) : (
                  <BarChart data={run.chart.data}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border, #333)" />
                    <XAxis dataKey={run.chart.xKey} tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <ReTooltip />
                    {run.chart.series.map((s, i) => (
                      <Bar key={s.key} dataKey={s.key} name={s.label} fill={seriesColors[i % seriesColors.length]} />
                    ))}
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          )}

          {/* Tabular preview */}
          <div className="mt-4 overflow-x-auto max-h-64 rounded-lg border border-border">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-bg-surface text-text-muted">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">{run.chart.xKey}</th>
                  {run.chart.series.map((s) => (
                    <th key={s.key} className="text-left px-3 py-2 font-semibold">{s.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {run.result.rows.map((row, i) => (
                  <tr key={i} className="border-t border-border/50">
                    <td className="px-3 py-1.5 text-text-primary font-mono">{String(row[run.chart.xKey] ?? "—")}</td>
                    {run.chart.series.map((s) => (
                      <td key={s.key} className="px-3 py-1.5 text-text-secondary tabular-nums">{String(row[s.key] ?? "—")}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Legacy saved-report CSV result */}
      {legacyRun?.csv && (
        <Card className="p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <div>
              <h3 className="text-sm font-bold text-text-primary">{legacyRun.reportName} — legacy export</h3>
              <p className="text-[11px] text-text-muted">{legacyRun.message ?? `${legacyRun.rowCount} row(s)`}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => exportResult("csv")}><Download className="size-3.5" /> CSV</Button>
          </div>
          <pre className="text-[11px] text-text-muted whitespace-pre-wrap max-h-48 overflow-y-auto rounded-lg bg-bg-base p-3">{legacyRun.csv}</pre>
        </Card>
      )}
    </div>
  );
}
