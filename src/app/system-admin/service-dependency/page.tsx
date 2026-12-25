// src/app/system-admin/service-dependency/page.tsx
// Service dependency graph page. Consumes /api/system-admin/service-dependency.
// Statuses come from the live health engine; never fabricated.

"use client";

import * as React from "react";
import { AdminPageHeader, MetricCard } from "@/components/admin/AdminPageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Activity, Database, Network, RotateCw, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface ServiceNode {
  id: string;
  label: string;
  status: string;
}

interface ServiceEdge {
  from: string;
  to: string;
}

interface DependencyData {
  available: boolean;
  source: string;
  error?: string;
  nodes: ServiceNode[];
  edges: ServiceEdge[];
}

function statusColor(status: string): string {
  switch (status) {
    case "healthy": return "#16a34a";
    case "degraded": return "#ca8a04";
    case "critical":
    case "unhealthy": return "#dc2626";
    default: return "#94a3b8";
  }
}

function statusBg(status: string): string {
  switch (status) {
    case "healthy": return "bg-sys-success-bg/20 border-sys-success-border/50 text-sys-success-600";
    case "degraded": return "bg-sys-warning-bg/20 border-sys-warning-border/50 text-sys-warning-600";
    case "critical":
    case "unhealthy": return "bg-sys-critical-bg/20 border-sys-critical-border/50 text-sys-critical-600";
    default: return "bg-sys-neutral-bg/20 border-sys-neutral-border/50 text-sys-neutral-600";
  }
}

export default function ServiceDependencyPage() {
  const [data, setData] = React.useState<DependencyData | undefined>(undefined);
  const [error, setError] = React.useState<string | undefined>(undefined);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/system-admin/service-dependency", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => { if (!cancelled) setData(json); })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load service dependency graph"); })
      .finally(() => { if (!cancelled) setLoading(false); });
  }, []);

  const refresh = () => {
    setLoading(true);
    setError(undefined);
    fetch("/api/system-admin/service-dependency", { cache: "no-store" })
      .then(async (r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); })
      .then((json) => { setData(json); setError(undefined); })
      .catch((err) => { setError(err instanceof Error ? err.message : "Failed to load service dependency graph"); })
      .finally(() => { setLoading(false); });
  };

  const nodesMap = new Map(data?.nodes.map((n) => [n.id, n]));
  const edges = data?.edges ?? [];
  const svgSize = 760;
  const nodeRadius = 70;

  const healthyCount = data?.nodes.filter((n) => n.status === "healthy").length ?? 0;
  const degradedCount = data?.nodes.filter((n) => n.status === "degraded").length ?? 0;
  const criticalCount = data?.nodes.filter((n) => n.status === "critical" || n.status === "unhealthy").length ?? 0;

  const getEdgeCoords = (fromId: string, toId: string) => {
    const layout: Record<string, { cx: number; cy: number }> = {
      database: { cx: 120, cy: svgSize / 2 },
      cache: { cx: svgSize / 2, cy: 160 },
      services: { cx: svgSize / 2, cy: svgSize / 2 },
      gateways: { cx: svgSize - 120, cy: svgSize / 2 },
      env: { cx: svgSize - 120, cy: svgSize / 2 - 140 },
    };
    const a = layout[fromId] ?? { cx: svgSize / 2, cy: svgSize / 2 };
    const b = layout[toId] ?? { cx: svgSize / 2, cy: svgSize / 2 };
    return { x1: a.cx + (b.cx - a.cx) * 0.3, y1: a.cy + (b.cy - a.cy) * 0.3, x2: b.cx - (b.cx - a.cx) * 0.3, y2: b.cy - (b.cy - a.cy) * 0.3 };
  };

  return (
    <section className="space-y-6" data-theme="sysadmin">
      <AdminPageHeader
        title="Service Dependency Graph"
        subtitle="Real-time service topology with live statuses from the system health engine."
        breadcrumbs={[{ label: "System Admin" }, { label: "Detect" }, { label: "Service Dependency Graph" }]}
        action={
          <button
            type="button"
            onClick={refresh}
            disabled={loading}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-sys-neutral-border bg-transparent text-sys-text-muted font-medium hover:bg-sys-surface-hover disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RotateCw className="h-3 w-3 animate-spin" /> Refresh
          </button>
        }
      />

      <section className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <MetricCard label="Total services" value={data?.nodes.length ?? 0} status="healthy" trend="neutral" icon={Network} />
        <MetricCard label="Healthy" value={healthyCount} status={healthyCount === data?.nodes.length ? "healthy" : degradedCount > 0 || criticalCount > 0 ? "degraded" : "unknown"} trend="neutral" icon={Database} />
        <MetricCard label="Degraded" value={degradedCount} status={degradedCount > 0 ? "degraded" : "healthy"} trend="neutral" icon={Activity} />
        <MetricCard label="Critical/Unavailable" value={criticalCount} status={criticalCount > 0 ? "critical" : "healthy"} trend="neutral" icon={AlertCircle} />
      </section>

      <Card className="border sysadmin-border bg-sys-surface">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Network className="h-4 w-4" /> Service topology
          </CardTitle>
        </CardHeader>
        <CardContent className="p-4">
          {loading ? (
            <div className="h-80 flex items-center justify-center">
              <Skeleton className="h-8 w-32" />
            </div>
          ) : error ? (
            <div className="p-4 rounded-lg bg-sys-critical-bg/10 border border-sys-critical-border/30 text-sys-critical-600 text-sm">
              {error}
            </div>
          ) : (
            <>
              <svg
                width={svgSize}
                height={svgSize}
                className="w-full max-w-[760px] mx-auto"
                viewBox={`0 0 ${svgSize} ${svgSize}`}
              >
                {/* Edges */}
                {edges.map((e) => {
                  const { x1, y1, x2, y2 } = getEdgeCoords(e.from, e.to);
                  return (
                    <line
                      key={e.from + e.to}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke="currentColor"
                      strokeOpacity={0.35}
                      strokeWidth={2}
                      className="text-sys-border"
                      markerEnd="url(#arrow)"
                    />
                  );
                })}
                <defs>
                  <marker id="arrow" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto" markerWidth="6" markerHeight="6">
                    <path d="M0,0 L0,6 L9,3 z" fill="currentColor" fillOpacity={0.4} />
                  </marker>
                </defs>
                {/* Nodes */}
                {data?.nodes.map((n) => {
                  const layout: Record<string, { cx: number; cy: number }> = {
                    database: { cx: 120, cy: svgSize / 2 },
                    cache: { cx: svgSize / 2, cy: 160 },
                    services: { cx: svgSize / 2, cy: svgSize / 2 },
                    gateways: { cx: svgSize - 120, cy: svgSize / 2 },
                    env: { cx: svgSize - 120, cy: svgSize / 2 - 140 },
                  };
                  const pos = layout[n.id] ?? { cx: svgSize / 2, cy: svgSize / 2 };
                  return (
                    <g key={n.id} transform={`translate(${pos.cx},${pos.cy})`}>
                      <circle
                        r={nodeRadius / 3}
                        fill="var(--sys-surface)"
                        stroke={statusColor(n.status)}
                        strokeWidth={3}
                        className="text-sys-text-primary"
                      />
                      <text
                        x={0}
                        y={8}
                        textAnchor="middle"
                        fill="var(--sys-text-muted)"
                        fontSize={10}
                        className="font-medium"
                      >
                        {n.label}
                      </text>
                      <text
                        x={0}
                        y={24}
                        textAnchor="middle"
                        fill={statusColor(n.status)}
                        fontSize={11}
                        fontWeight={600}
                      >
                        {n.status}
                      </text>
                    </g>
                  );
                })}
              </svg>

              <div className="mt-4 flex items-center gap-2 text-xs text-sys-text-muted">
                <span className="flex items-center gap-1">
                  <circle r="3" fill="#16a34a" /> Healthy
                </span>
                <span className="flex items-center gap-1">
                  <circle r="3" fill="#ca8a04" /> Degraded
                </span>
                <span className="flex items-center gap-1">
                  <circle r="3" fill="#dc2626" /> Critical / Unavailable
                </span>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {data && (
        <Card className="border sysadmin-border bg-sys-surface">
          <CardHeader>
            <CardTitle className="text-sm font-semibold uppercase tracking-wider text-sys-text-muted">Component status</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-left w-28">Component</TableHead>
                  <TableHead className="text-center w-20">Status</TableHead>
                  <TableHead className="text-left">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.nodes.map((n) => {
                  const comp = data.nodes.find((x) => x.id === n.id);
                  return (
                    <TableRow key={n.id}>
                      <TableCell className="font-mono text-sm">{n.label}</TableCell>
                      <TableCell className="text-center">
                        <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", statusBg(n.status))}>
                          {n.status}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm text-sys-text-secondary">
                        {n.status === "healthy" ? "Operational" : n.status === "degraded" ? "Degraded" : "Unavailable"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </section>
  );
}
