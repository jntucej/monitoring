// src/app/system-admin/api-observability/page.tsx
// Endpoint-level API observability page. Consumes /api/system-admin/api-observability.

"use client";

import * as React from "react";
import { AdminPageHeader, MetricCard } from "@/components/admin/AdminPageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Activity, Terminal, AlertCircle, CheckCircle, ExternalLink } from "lucide-react";
import { cn } from "@/lib/utils";

interface Endpoint {
  method: string;
  path: string;
  status: number;
  rps: number;
  errorRate: number;
  p50Ms: number | null;
  statusClass: string;
}

interface ApiObservabilityData {
  totalRequestsPerMinute: number;
  source: string;
  error?: string;
  endpoints: Endpoint[];
}

function statusBadge(cls: string) {
  const cfg: Record<string, string> = {
    healthy: "bg-sys-success-bg text-sys-success-600 border-sys-success-border/50",
    warning: "bg-sys-warning-bg text-sys-warning-600 border-sys-warning-border/50",
    critical: "bg-sys-critical-bg text-sys-critical-600 border-sys-critical-border/50",
  };
  const base = "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border";
  return <span className={cn(base, cfg[cls] || "bg-sys-neutral-bg text-sys-neutral-600 border-sys-neutral-border/50")}>{cls}</span>;
}

export default function ApiObservabilityPage() {
  const [data, setData] = React.useState<ApiObservabilityData | undefined>(undefined);
  const [error, setError] = React.useState<string | undefined>(undefined);
  const [loading, setLoading] = React.useState(true);
  const [drilldown, setDrilldown] = React.useState<{ method: string; path: string; data: any; loading: boolean; error?: string } | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/system-admin/api-observability", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => { if (!cancelled) setData(json); })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load API observability"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const totalRps = data?.endpoints.reduce((sum, e) => sum + e.rps, 0) ?? 0;
  const avgErrorRate =
    (data?.endpoints?.length ?? 0) > 0
      ? (data?.endpoints ?? []).reduce((sum, e) => sum + e.errorRate, 0) / (data?.endpoints?.length ?? 1)
      : 0;

  const openDrilldown = async (method: string, path: string) => {
    setDrilldown({ method, path, data: null, loading: true, error: undefined });
    try {
      const res = await fetch(`/api/system-admin/api-observability?method=${encodeURIComponent(method)}&path=${encodeURIComponent(path)}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      setDrilldown((prev) => prev ? { ...prev, data: json, loading: false } : prev);
    } catch (err) {
      setDrilldown((prev) => prev ? { ...prev, error: err instanceof Error ? err.message : "Drilldown failed", loading: false } : prev);
    }
  };

  return (
    <section className="space-y-6" data-theme="sysadmin">
      <AdminPageHeader
        title="API Observability"
        subtitle="Per-endpoint request rates, error rates, and p50 latency discovered from Prometheus."
        breadcrumbs={[{ label: "System Admin" }, { label: "Detect" }, { label: "API Observability" }]}
      />

      <section className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <MetricCard
          label="Requests / minute"
          value={Math.round(totalRps * 5).toLocaleString()}
          status={loading || !data ? "unknown" : avgErrorRate > 5 ? "critical" : "healthy"}
          trend="neutral"
          icon={Terminal}
        />
        <MetricCard
          label="Endpoints"
          value={data?.endpoints.length ?? 0}
          status="healthy"
          trend="neutral"
          icon={Activity}
        />
        <MetricCard
          label="Avg error rate"
          value={Number.isFinite(avgErrorRate) ? avgErrorRate.toFixed(1) + "%" : "—"}
          status={loading || !data ? "unknown" : avgErrorRate > 5 ? "critical" : "healthy"}
          trend="neutral"
          icon={AlertCircle}
        />
        <MetricCard
          label="Source"
          value={data?.source ?? "—"}
          status={loading || !data ? "unknown" : data.error ? "critical" : "healthy"}
          trend="neutral"
          icon={CheckCircle}
        />
      </section>

      <Card className="border sysadmin-border bg-sys-surface">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Terminal className="h-4 w-4" /> Endpoint inventory
          </CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="h-40 flex items-center justify-center">
              <Skeleton className="h-8 w-32" />
            </div>
          ) : error ? (
            <div className="p-4 rounded-lg bg-sys-critical-bg/10 border border-sys-critical-border/30 text-sys-critical-600 text-sm">
              {error}
            </div>
          ) : data?.endpoints.length === 0 ? (
            <div className="p-4 text-center text-sys-text-muted">
              No endpoints discovered from Prometheus. Check that api_requests_total
              metrics exist and are being scraped.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-left w-12">Method</TableHead>
                  <TableHead className="text-left">Path</TableHead>
                  <TableHead className="text-center w-20">Status</TableHead>
                  <TableHead className="text-right w-20">RPS</TableHead>
                  <TableHead className="text-right w-24">Error rate</TableHead>
                  <TableHead className="text-right w-24">p50 latency</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data?.endpoints ?? []).map((e) => (
                  <TableRow key={`${e.method}:${e.path}:${e.status}`}>
                    <TableCell className="font-mono text-sm">{e.method}</TableCell>
                    <TableCell className="font-mono text-sm">{e.path}</TableCell>
                    <TableCell className="text-center">{statusBadge(e.statusClass)}</TableCell>
                    <TableCell className="text-right text-sm font-mono">{e.rps}</TableCell>
                    <TableCell className="text-right text-sm font-mono">{e.errorRate.toFixed(1)}%</TableCell>
                    <TableCell className="text-right text-sm font-mono">
                      {e.p50Ms === null ? "—" : e.p50Ms.toFixed(0) + " ms"}
                    </TableCell>
                    <TableCell className="text-center w-20">
                      <button
                        type="button"
                        onClick={() => openDrilldown(e.method, e.path)}
                        disabled={drilldown?.loading}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-sys-neutral-border bg-transparent text-sys-text-muted text-xs font-medium hover:bg-sys-surface-hover disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Drill
                      </button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

            {drilldown && (
              <Card className="border sysadmin-border bg-sys-surface">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <ExternalLink className="h-4 w-4" /> Drilldown: {drilldown.method} {drilldown.path}
                  </CardTitle>
                  <button
                    type="button"
                    onClick={() => setDrilldown(null)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-sys-neutral-border bg-transparent text-sys-text-muted text-xs font-medium hover:bg-sys-surface-hover"
                  >
                    Close
                  </button>
                </CardHeader>
                <CardContent className="space-y-2">
                  {drilldown.loading ? (
                    <div className="h-32 flex items-center justify-center">
                      <Skeleton className="h-8 w-32" />
                    </div>
                  ) : drilldown.error ? (
                    <div className="p-4 rounded-lg bg-sys-critical-bg/10 border border-sys-critical-border/30 text-sys-critical-600 text-sm">
                      {drilldown.error}
                    </div>
                  ) : drilldown.data ? (
                    <>
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                        <MetricCard
                          label="Method"
                          value={drilldown.data.method}
                          status="unknown"
                          trend="neutral"
                          icon={Terminal}
                        />
                        <MetricCard
                          label="Path"
                          value={drilldown.data.path}
                          status="unknown"
                          trend="neutral"
                          icon={ExternalLink}
                        />
                        <MetricCard
                          label="Source"
                          value={drilldown.data.source ?? "—"}
                          status={drilldown.data.source === "unavailable" ? "critical" : "healthy"}
                          trend="neutral"
                          icon={CheckCircle}
                        />
                        <MetricCard
                          label="Error"
                          value={drilldown.data.error ? drilldown.data.error.slice(0, 30) : "—"}
                          status={drilldown.data.error ? "critical" : "healthy"}
                          trend="neutral"
                          icon={AlertCircle}
                        />
                      </div>
                      <div className="grid grid-cols-1 gap-4">
                        <Card>
                          <CardHeader>
                            <CardTitle>Status breakdown</CardTitle>
                          </CardHeader>
                          <CardContent>
                            {drilldown.data.statuses?.length ? (
                              <Table>
                                <TableHeader>
                                  <TableRow>
                                    <TableHead className="text-left w-20">Status code</TableHead>
                                    <TableHead className="text-left">Rate (rps)</TableHead>
                                  </TableRow>
                                </TableHeader>
                                <TableBody>
                                  {drilldown.data.statuses.map((s: any) => (
                                    <TableRow key={s.statusCode}>
                                      <TableCell className="font-mono text-sm">{s.statusCode}</TableCell>
                                      <TableCell className="text-right text-sm font-mono">{s.rate}</TableCell>
                                    </TableRow>
                                  ))}
                                </TableBody>
                              </Table>
                            ) : (
                              <div className="p-4 text-center text-sys-text-muted">No status breakdown available.</div>
                            )}
                          </CardContent>
                        </Card>
                        <Card>
                          <CardHeader>
                            <CardTitle>Latency quantiles</CardTitle>
                          </CardHeader>
                          <CardContent>
                            <Table>
                              <TableHeader>
                                <TableRow>
                                  <TableHead className="text-left w-24">Quantile</TableHead>
                                  <TableHead className="text-left">Latency</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {["p50", "p95", "p99"].map((q) => {
                                  const val = drilldown.data.latencies?.[q];
                                  return (
                                    <TableRow key={q}>
                                      <TableCell className="font-mono text-sm">{q.toUpperCase()}</TableCell>
                                      <TableCell className="text-right text-sm font-mono">
                                        {val === null ? "—" : val.toFixed(3) + " s"}
                                      </TableCell>
                                    </TableRow>
                                  );
                                })}
                              </TableBody>
                            </Table>
                          </CardContent>
                        </Card>
                      </div>
                    </>
                  ) : (
                    <div className="p-4 text-center text-sys-text-muted">Select an endpoint to drill down.</div>
                  )}
                </CardContent>
              </Card>
            )}
          </section>
  );
}
