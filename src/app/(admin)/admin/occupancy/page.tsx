"use client";

import { useCallback, useEffect, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { OccupancyHeatmap } from "@/components/admin/OccupancyHeatmap";
import { CampusDigitalTwin } from "@/components/admin/CampusDigitalTwin";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { RolePresenceSunburst, DepartmentPresenceBars } from "@/components/presence/infographics/RolePresenceSunburst";
import { PresenceCommandCenter } from "@/components/presence/PresenceCommandCenter";
import { GateMonitorConsole } from "@/components/monitoring/GateMonitorConsole";
import { getAuthHeaders } from "@/lib/utils";
import { usePolling } from "@/hooks/usePolling";

interface OccupancyCurrent {
  total: number;
  totalOut: number;
  averagePresencePct: number;
  capacity: number;
  byType: {
    student: number;
    faculty: number;
    staff: number;
    worker: number;
    visitor: number;
    parent: number;
  };
  byTypeOut: {
    student: number;
    faculty: number;
    staff: number;
    worker: number;
    visitor: number;
    parent: number;
  };
  byDepartment: Record<string, number>;
  lastUpdated: string;
}

async function fetchOccupancy(): Promise<OccupancyCurrent | null> {
  try {
    const res = await fetch("/api/occupancy/current", { headers: getAuthHeaders(), cache: "no-store" });
    if (!res.ok) return null;
    const body = await res.json();
    const data = body?.data ?? body;
    if (typeof data?.total !== "number") return null;
    return data as OccupancyCurrent;
  } catch {
    return null;
  }
}

export default function OccupancyPage() {
  const [stats, setStats] = useState<OccupancyCurrent | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const s = await fetchOccupancy();
    setStats(s);
    setError(s ? null : "Live occupancy unavailable");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  usePolling(load, { intervalMs: 30_000 });

  const pct = stats && stats.capacity > 0 ? Math.round((stats.total / stats.capacity) * 100) : null;

  return (
    
      <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-4 sm:space-y-6">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Live campus presence and the digital twin view"
        why="Occupancy data here drives curfew exceptions, exam-day access rules, and space planning."
        contextLabel="Live campus presence and the digital twin view"
        statusSummary="Review current live campus presence and the digital twin view state and take action below."
        primaryAction={{ label: "Admin Overview", href: "/admin" }}
        secondaryAction={{ label: "Campus Reports", href: "/admin/reports" }}
      />
        <PageHeader
          title="Occupancy & Twin"
          subtitle="Live campus presence and the digital twin view"
        />

        {/* Live totals from /api/occupancy/current — real in-campus counts by role */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="surface-card p-3 sm:p-4">
            <p className="text-xs text-text-muted">Currently inside</p>
            <p className="text-2xl font-bold text-action-primary tabular-nums">
              {stats ? stats.total.toLocaleString() : <Skeleton className="h-7 w-16" />}
            </p>
            {pct !== null && !!stats && (
              <p className="text-xs text-text-muted">
                {pct}% of {stats.capacity.toLocaleString()} capacity
              </p>
            )}
          </div>
          <div className="surface-card p-3 sm:p-4">
            <p className="text-xs text-text-muted">Students in</p>
            <p className="text-2xl font-bold tabular-nums text-unit-c">
              {stats ? stats.byType.student.toLocaleString() : <Skeleton className="h-7 w-16" />}
            </p>
          </div>
          <div className="surface-card p-3 sm:p-4">
            <p className="text-xs text-text-muted">Students out</p>
            <p className="text-2xl font-bold tabular-nums">
              {stats ? stats.byTypeOut.student.toLocaleString() : <Skeleton className="h-7 w-16" />}
            </p>
          </div>
          <div className="surface-card p-3 sm:p-4">
            <p className="text-xs text-text-muted">Faculty in</p>
            <p className="text-2xl font-bold text-action-success tabular-nums">
              {stats ? stats.byType.faculty.toLocaleString() : <Skeleton className="h-7 w-16" />}
            </p>
          </div>
          <div className="surface-card p-3 sm:p-4">
            <p className="text-xs text-text-muted">Staff + workers in</p>
            <p className="text-2xl font-bold tabular-nums">
              {stats ? (stats.byType.staff + stats.byType.worker).toLocaleString() : <Skeleton className="h-7 w-16" />}
            </p>
          </div>
          <div className="surface-card p-3 sm:p-4">
            <p className="text-xs text-text-muted">Average presence</p>
            <p className="text-2xl font-bold tabular-nums">
              {stats ? `${stats.averagePresencePct}%` : <Skeleton className="h-7 w-16" />}
            </p>
          </div>
        </div>
        {error && !stats && (
          <p className="text-xs text-text-muted">{error}</p>
        )}

        {/* CEJOS Console — KPIs + gate×role matrix + scan feed + anomalies */}
        <section className="rounded-xl border border-border bg-bg-elevated p-4">
          <h2 className="mb-3 text-sm font-semibold">CEJOS Console</h2>
          <p className="mb-4 text-xs text-text-muted">Live KPIs, gate × role presence matrix, recent scans, and open anomalies. Click any cell to drill down.</p>
          <GateMonitorConsole role="admin" />
        </section>

        <section className="rounded-xl border border-border bg-bg-elevated p-4">
          <h2 className="mb-3 text-sm font-semibold">People Presence — backend-derived (taxonomy + uncategorized)</h2>
          <p className="mb-3 text-xs text-text-muted">Click any ring/bar/person; uncategorized people appear in the side-rail. Zero hardcoded filters.</p>
          <PresenceCommandCenter />
        </section>
        <WidgetBoundary title="Occupancy & Twin">
          {/* Live presence matrix heatmap */}
          <section className="rounded-xl border border-border bg-bg-elevated p-4">
            <h2 className="mb-3 text-sm font-semibold">Live Presence Matrix</h2>
            <p className="mb-3 text-xs text-text-muted">Click any ring/bar/person; uncategorized people appear in the side-rail. Zero hardcoded filters.</p>
            <OccupancyHeatmap />
          </section>
          {/* Digital Twin section */}
          <section className="rounded-xl border border-border bg-bg-elevated p-4">
            <h2 className="mb-3 text-sm font-semibold">2D Digital Twin Map</h2>
            <p className="mb-3 text-xs text-text-muted">Interactive map showing campus zones with real-time occupancy data.</p>
            <CampusDigitalTwin />
          </section>
        </WidgetBoundary>
      </div>
    
    

  );
}
