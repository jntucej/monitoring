"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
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
  Activity, AlertTriangle, ArrowRight, Building2, CheckCircle, Clock,
  Download, RefreshCw, Target, Users,
} from "lucide-react";
import type { OccupancyStats } from "@/lib/analytics-types";

const TYPE_META: Array<{
  key: keyof OccupancyStats["byType"];
  label: string;
  href: string;
}> = [
  { key: "student", label: "Students", href: "/admin/students" },
  { key: "faculty", label: "Faculty", href: "/admin/faculty" },
  { key: "staff", label: "Staff", href: "/admin/staff" },
  { key: "worker", label: "Workers", href: "/admin/workers" },
  { key: "visitor", label: "Visitors", href: "/admin/visitors" },
  { key: "parent", label: "Parents", href: "/admin/parents" },
];

const EMPTY_STATS: OccupancyStats = {
  total: 0,
  totalOut: 0,
  averagePresencePct: 0,
  byType: { student: 0, faculty: 0, staff: 0, worker: 0, visitor: 0, parent: 0 },
  byTypeOut: { student: 0, faculty: 0, staff: 0, worker: 0, visitor: 0, parent: 0 },
  byDepartment: {},
  lastUpdated: new Date().toISOString(),
  zones: [],
  capacity: 0,
};

function normalizeStats(payload: Partial<OccupancyStats> | null | undefined): OccupancyStats {
  const byType = payload?.byType ?? EMPTY_STATS.byType;
  const byTypeOut = payload?.byTypeOut ?? EMPTY_STATS.byTypeOut;
  return {
    total: Number(payload?.total ?? 0),
    totalOut: Number(payload?.totalOut ?? 0),
    averagePresencePct: Number(payload?.averagePresencePct ?? 0),
    byType: {
      student: Number(byType.student ?? 0),
      faculty: Number(byType.faculty ?? 0),
      staff: Number(byType.staff ?? 0),
      worker: Number(byType.worker ?? 0),
      visitor: Number(byType.visitor ?? 0),
      parent: Number(byType.parent ?? 0),
    },
    byTypeOut: {
      student: Number(byTypeOut.student ?? 0),
      faculty: Number(byTypeOut.faculty ?? 0),
      staff: Number(byTypeOut.staff ?? 0),
      worker: Number(byTypeOut.worker ?? 0),
      visitor: Number(byTypeOut.visitor ?? 0),
      parent: Number(byTypeOut.parent ?? 0),
    },
    byDepartment: payload?.byDepartment ?? {},
    lastUpdated: payload?.lastUpdated ?? new Date().toISOString(),
    zones: Array.isArray(payload?.zones) ? payload.zones : [],
    capacity: Number(payload?.capacity ?? 0),
  };
}

/**
 * Live Occupancy — backed by `/api/analytics/occupancy` which returns the live
 * OccupancyStats snapshot (people currently inside, by type, by department,
 * zones, and total capacity). Every breakdown row drills into its register.
 */
export function OccupancyAnalytics() {
  const token = useAuthStore((s) => s.token);
  const addToast = useUIStore((s) => s.addToast);

  const [stats, setStats] = useState<OccupancyStats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [typeChart, setTypeChart] = useState<ChartType>("bar");
  const [deptChart, setDeptChart] = useState<ChartType>("bar");

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch("/api/analytics/occupancy", { headers });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json.success === false) {
        throw new Error(
          typeof json.error === "string"
            ? json.error
            : json?.error?.message || `HTTP ${res.status}`,
        );
      }
      setStats(normalizeStats(json.data ?? json));
      setError(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Network error";
      setError(message);
      addToast({ variant: "error", title: "Failed to load live occupancy", message });
    } finally {
      setLoading(false);
    }
  }, [token, addToast]);

  useEffect(() => {
    fetchData().catch(() => {});
  }, [fetchData]);

  const utilization =
    stats && stats.capacity > 0 ? Math.round((stats.total / stats.capacity) * 100) : null;
  const available = stats ? Math.max(0, stats.capacity - stats.total) : 0;

  const typeRows = useMemo(
    () =>
      TYPE_META.map((meta) => {
        const count = stats?.byType[meta.key] ?? 0;
        const pct =
          stats && stats.total > 0 ? Math.round((count / stats.total) * 100) : 0;
        return { ...meta, count, pct };
      }),
    [stats],
  );

  const typeData = useMemo(
    () => typeRows.map((r) => ({ label: r.label, count: r.count })),
    [typeRows],
  );
  const typeSeries: SeriesDef[] = [
    { key: "count", label: "People inside", color: "var(--action-primary)", type: "bar" },
  ];

  const deptRows = useMemo(
    () =>
      Object.entries(stats?.byDepartment ?? {})
        .map(([code, count]) => ({ code, count: Number(count) }))
        .sort((a, b) => b.count - a.count),
    [stats],
  );
  const deptData = useMemo(
    () => deptRows.slice(0, 12).map((d) => ({ department: d.code, count: d.count })),
    [deptRows],
  );
  const deptSeries: SeriesDef[] = [
    { key: "count", label: "People inside", color: "var(--action-success)", type: "bar" },
  ];

  const zoneRows = useMemo(() => {
    const zones = stats?.zones ?? [];
    const totalCapacity = zones.reduce((s, z) => s + Number(z.capacity || 0), 0);
    return zones.map((z) => ({
      ...z,
      sharePct: totalCapacity > 0 ? Math.round((Number(z.capacity || 0) / totalCapacity) * 100) : 0,
    }));
  }, [stats]);

  const exportCsv = () => {
    if (!stats) return;
    const rows: Array<Array<string | number>> = [
      ["section", "name", "count"],
      ...typeRows.map((r) => ["byType", r.key, r.count]),
      ...deptRows.map((d) => ["byDepartment", d.code, d.count]),
      ...zoneRows.map((z) => ["zone_capacity", z.name, z.capacity]),
    ];
    const csv = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `live-occupancy-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const isEmpty = !!stats && stats.total === 0 && stats.zones.length === 0;

  return (
    <div className="space-y-6 p-4 md:p-6">
      {/* Header */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-6 w-6 items-center justify-center rounded-xl bg-emerald-500/15 text-action-success">
            <Building2 className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xl font-semibold text-text-primary">Live Occupancy</p>
            <p className="text-xs text-text-muted">
              People currently inside by type, department, and zone capacity
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="offline" className="gap-1">
            <Clock className="size-3.5" />
            {stats ? new Date(stats.lastUpdated).toLocaleTimeString() : "—"}
          </Badge>
          <Button variant="secondary" size="sm" onClick={exportCsv} disabled={!stats}>
            <Download className="mr-1.5 h-3.5 w-3.5" /> Export
          </Button>
          <Button variant="secondary" size="sm" onClick={fetchData} disabled={loading}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
          <Link
            href="/admin/occupancy"
            className="inline-flex items-center gap-1 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-semibold text-text-primary hover:bg-bg-elevated transition-colors"
          >
            Occupancy Map <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      {error && (
        <div role="alert" className="surface-card flex items-center gap-2 bg-rose-500/10 p-3 text-xs text-action-danger">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isEmpty && (
        <div className="surface-card flex items-center gap-3 p-6 text-sm text-text-muted">
          <CheckCircle className="h-4 w-4 text-action-success" />
          No one is currently checked in and no zones are configured.
        </div>
      )}

      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <WidgetBoundary title="People Inside">
          <KpiCard
            label="People Inside"
            value={stats ? String(stats.total) : "—"}
            sub="Currently status IN"
            icon={Users}
            tint="var(--action-success)"
            drilldown={{ label: "Open occupancy map", href: "/admin/occupancy" }}
          />
        </WidgetBoundary>
        <WidgetBoundary title="Capacity Utilisation">
          <KpiCard
            label="Capacity Utilisation"
            value={utilization === null ? "—" : `${utilization}%`}
            sub={stats && stats.capacity > 0 ? `${stats.total} / ${stats.capacity}` : "No capacity data"}
            icon={Target}
            tint="var(--action-primary)"
            drilldown={{ label: "Open occupancy map", href: "/admin/occupancy" }}
          />
        </WidgetBoundary>
        <WidgetBoundary title="Available Space">
          <KpiCard
            label="Available Space"
            value={stats && stats.capacity > 0 ? String(available) : "—"}
            sub={stats && stats.capacity > 0 ? `of ${stats.capacity} capacity` : "No capacity data"}
            icon={Activity}
            tint="var(--unit-c)"
            drilldown={{ label: "Open occupancy map", href: "/admin/occupancy" }}
          />
        </WidgetBoundary>
        <WidgetBoundary title="Configured Zones">
          <KpiCard
            label="Configured Zones"
            value={stats ? String(stats.zones.length) : "—"}
            sub="Zones across campus"
            icon={Building2}
            tint="var(--action-warning)"
            drilldown={{ label: "Open occupancy map", href: "/admin/occupancy" }}
          />
        </WidgetBoundary>
      </div>

      {/* People by Type */}
      <Card className="glass-card">
        <CardHeader className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle className="text-sm font-semibold">People Inside by Type</CardTitle>
            <p className="mt-0.5 text-xs text-text-muted">
              Select a row to open the matching people directory.
            </p>
          </div>
          <ChartTypeSwitcher value={typeChart} onChange={setTypeChart} compact />
        </CardHeader>
        <CardContent className="space-y-4">
          {typeRows.every((r) => r.count === 0) ? (
            <p className="text-xs text-text-muted">No people currently checked in.</p>
          ) : (
            <>
              <WidgetBoundary title="People Inside by Type">
                <ChartRenderer
                  type={typeChart}
                  data={typeData}
                  xKey="label"
                  series={typeSeries}
                  height={240}
                />
              </WidgetBoundary>
              <div className="space-y-2">
                {typeRows.map((row) => (
                  <Link
                    key={row.key}
                    href={row.href}
                    className="flex items-center justify-between rounded-lg border border-border/70 bg-bg-surface px-3 py-2 text-xs hover:border-indigo-300 hover:bg-indigo-50/60 dark:hover:bg-indigo-500/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    title={`Open ${row.label.toLowerCase()} directory`}
                  >
                    <span className="font-medium text-text-primary">{row.label}</span>
                    <span className="flex items-center gap-2 font-mono text-text-muted">
                      <span className="text-text-primary font-bold">{row.count}</span>
                      <span>({row.pct}%)</span>
                      <ArrowRight className="h-3 w-3" />
                    </span>
                  </Link>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* People by Department */}
      <Card className="glass-card">
        <CardHeader className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle className="text-sm font-semibold">People Inside by Department</CardTitle>
            <p className="mt-0.5 text-xs text-text-muted">
              Counts by department code; click a department to drill into its students.
            </p>
          </div>
          <ChartTypeSwitcher value={deptChart} onChange={setDeptChart} compact />
        </CardHeader>
        <CardContent className="space-y-4">
          {deptRows.length === 0 ? (
            <p className="text-xs text-text-muted">No departmental occupancy data.</p>
          ) : (
            <>
              <WidgetBoundary title="People Inside by Department">
                <ChartRenderer
                  type={deptChart}
                  data={deptData}
                  xKey="department"
                  series={deptSeries}
                  height={240}
                />
              </WidgetBoundary>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {deptRows.map((d) => (
                  <Link
                    key={d.code}
                    href={`/admin/students?dept=${encodeURIComponent(d.code)}`}
                    className="flex items-center justify-between rounded-lg border border-border/70 bg-bg-surface px-3 py-2 text-xs hover:border-indigo-300 hover:bg-indigo-50/60 dark:hover:bg-indigo-500/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                    title={`Open ${d.code} students`}
                  >
                    <span className="truncate font-medium text-text-primary">{d.code}</span>
                    <span className="flex items-center gap-1.5 font-mono text-text-muted">
                      <span className="font-bold text-text-primary">{d.count}</span>
                      <ArrowRight className="h-3 w-3" />
                    </span>
                  </Link>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Zones */}
      <Card className="glass-card">
        <CardHeader className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle className="text-sm font-semibold">Campus Zones</CardTitle>
            <p className="mt-0.5 text-xs text-text-muted">
              Configured zones and their declared capacities. Capacity share is computed from zones only.
            </p>
          </div>
          <Link
            href="/admin/occupancy"
            className="inline-flex items-center gap-1 text-xs font-semibold text-action-primary hover:underline"
          >
            Open occupancy map <ArrowRight className="h-3 w-3" />
          </Link>
        </CardHeader>
        <CardContent>
          {zoneRows.length === 0 ? (
            <p className="text-xs text-text-muted">No zones configured.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-text-muted">
                    <th className="px-3 py-2">Zone</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2 text-right">Capacity</th>
                    <th className="px-3 py-2">Share of total capacity</th>
                  </tr>
                </thead>
                <tbody>
                  {zoneRows.map((z) => (
                    <tr key={z.id} className="border-b border-border/50">
                      <td className="px-3 py-2.5 font-medium text-text-primary">{z.name}</td>
                      <td className="px-3 py-2.5 text-xs text-text-muted">{z.type}</td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums text-text-primary">
                        {z.capacity}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <div className="h-1.5 w-28 overflow-hidden rounded-full bg-bg-elevated">
                            <div
                              className="h-full rounded-full bg-indigo-600"
                              style={{ width: `${Math.min(100, z.sharePct)}%` }}
                            />
                          </div>
                          <span className="font-mono text-xs text-text-muted">{z.sharePct}%</span>
                        </div>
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

export default OccupancyAnalytics;
