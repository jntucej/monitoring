// src/app/system-admin/security/page.tsx
// ServerGuard IDS integration page. Consumes /api/system-admin/serverguard.
// Reports honestly when ServerGuard has no reachable API.

"use client";

import * as React from "react";
import { AdminPageHeader, MetricCard } from "@/components/admin/AdminPageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Activity, ShieldAlert, AlertCircle, CheckCircle, RotateCw, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

interface IDSEvent {
  id: string;
  severity: string;
  source: string;
  message: string;
  timestamp: string | null;
  acknowledged: boolean;
}

interface ServerGuardData {
  available: boolean;
  source: string;
  reason: string;
  events: IDSEvent[];
  summary: { total: number; critical: number; high: number; medium: number; low: number; unacknowledged: number };
}

function severityBadge(sev: string) {
  const cfg: Record<string, string> = {
    critical: "bg-sys-critical-bg text-sys-critical-600 border-sys-critical-border/50",
    high: "bg-sys-warning-bg text-sys-warning-600 border-sys-warning-border/50",
    medium: "bg-sys-primary-bg text-sys-primary-600 border-sys-primary-border/50",
    low: "bg-sys-neutral-bg text-sys-neutral-600 border-sys-neutral-border/50",
  };
  const base = "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border";
  return <span className={cn(base, cfg[sev.toLowerCase()] || "bg-sys-neutral-bg text-sys-neutral-600 border-sys-neutral-border/50")}>{sev}</span>;
}

export default function SecurityPage() {
  const [data, setData] = React.useState<ServerGuardData | undefined>(undefined);
  const [error, setError] = React.useState<string | undefined>(undefined);
  const [loading, setLoading] = React.useState(true);
  const [acknowledging, setAcknowledging] = React.useState<string | null>(null);
  const [ackError, setAckError] = React.useState<string | undefined>(undefined);
  const [ackConfirm, setAckConfirm] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/system-admin/serverguard", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => { if (!cancelled) setData(json); })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load IDS data"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const summary = data?.summary;

  const refresh = () => {
    setLoading(true);
    setError(undefined);
    fetch("/api/system-admin/serverguard", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => { setData(json); setError(undefined); })
      .catch((err) => { setError(err instanceof Error ? err.message : "Failed to load IDS data"); })
      .finally(() => { setLoading(false); });
  };

  const handleAcknowledge = async (id: string) => {
    setAckError(undefined);
    setAckConfirm(null);
    try {
      const res = await fetch(`/api/system-admin/serverguard?id=${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "acknowledge" }),
      });
      if (res.status === 503) {
        // Honest: ServerGuard sg-api has no reachable endpoint; surface it.
        setError("ServerGuard sg-api is not reachable (503). Acknowledge is unavailable.");
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      // Update the acknowledged state for this event optimistically.
      setData((prev) => prev ? {
        ...prev,
        events: prev.events.map((e) => e.id === id ? { ...e, acknowledged: true } : e),
        summary: prev.summary ? { ...prev.summary, unacknowledged: Math.max(0, prev.summary.unacknowledged - 1) } : prev.summary,
      } : prev);
    } catch (err) {
      setAckError(err instanceof Error ? err.message : "Acknowledge failed");
    }
  };

  return (
    <section className="space-y-6" data-theme="sysadmin">
      <AdminPageHeader
        title="Security (ServerGuard IDS)"
        subtitle="Intrusion detection events and severity summary from ServerGuard IDS."
        breadcrumbs={[{ label: "System Admin" }, { label: "Security Ops" }, { label: "Security (IDS)" }]}
      />

      <section className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <MetricCard
          label="Status"
          value={loading ? "—" : data?.available ? "Available" : "Unavailable"}
          status={loading ? "unknown" : data?.available ? "healthy" : "critical"}
          trend="neutral"
          icon={ShieldAlert}
        />
        <MetricCard
          label="Total events"
          value={summary?.total ?? 0}
          status={loading || !data ? "unknown" : summary?.total! > 0 ? "degraded" : "healthy"}
          trend="neutral"
          icon={Activity}
        />
        <MetricCard
          label="Critical"
          value={summary?.critical ?? 0}
          status={loading || !data ? "unknown" : summary?.critical! > 0 ? "critical" : "healthy"}
          trend="neutral"
          icon={AlertCircle}
        />
        <MetricCard
          label="Unacknowledged"
          value={summary?.unacknowledged ?? 0}
          status={loading || !data ? "unknown" : summary?.unacknowledged! > 0 ? "degraded" : "healthy"}
          trend="neutral"
          icon={CheckCircle}
        />
      </section>

      <Card className="border sysadmin-border bg-sys-surface">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4" /> IDS integration & events
          </CardTitle>
          <button
            onClick={refresh}
            disabled={loading || !data?.available}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-sys-neutral-border bg-transparent text-sys-text-muted text-xs font-medium hover:bg-sys-surface-hover disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading ? <RotateCw className="h-3 w-3 animate-spin" /> : <AlertTriangle className="h-3 w-3" />} Refresh
          </button>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="h-40 flex items-center justify-center">
              <Skeleton className="h-8 w-32" />
            </div>
          ) : error ? (
            <div className="p-4 rounded-lg bg-sys-critical-bg/10 border border-sys-critical-border/30 text-sys-critical-600 text-sm">
              <AlertCircle className="mr-2 h-4 w-4 inline" />
              {error}
            </div>
          ) : !data?.available ? (
            <div className="p-4 rounded-lg bg-sys-neutral-bg/10 border border-sys-neutral-border/30 text-sys-neutral-600 text-sm">
              <p>{data?.reason}</p>
              <p className="mt-2 text-xs text-sys-text-muted">
                Integration contract: forward caller access_token as Bearer to
                {data?.source} GET /api/v1/ids/events?limit=&offset=&severity=
              </p>
            </div>
          ) : data?.events.length === 0 ? (
            <div className="p-4 text-center text-sys-text-muted">
              No IDS events reported by ServerGuard.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-left w-20">Severity</TableHead>
                  <TableHead className="text-left w-24">Source</TableHead>
                  <TableHead className="text-left">Message</TableHead>
                  <TableHead className="text-left w-24">Timestamp</TableHead>
                  <TableHead className="text-center w-20">Acknowledged</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.events.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell>{severityBadge(e.severity)}</TableCell>
                    <TableCell className="font-mono text-xs text-sys-text-secondary">{e.source}</TableCell>
                    <TableCell className="text-sm">{e.message}</TableCell>
                    <TableCell className="font-mono text-xs">{e.timestamp ?? "—"}</TableCell>
                    <TableCell className="text-center w-32">
                      <div className="flex items-center justify-center gap-1">
                        <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", e.acknowledged ? "bg-sys-success-bg text-sys-success-600 border-sys-success-border/50" : "bg-sys-neutral-bg text-sys-neutral-600 border-sys-neutral-border/50")}>
                          {e.acknowledged ? "Yes" : "No"}
                        </span>
                        {e.acknowledged ? null : (
                          <>
                            {ackConfirm === e.id ? (
                              <button
                                onClick={() => handleAcknowledge(e.id)}
                                disabled={acknowledging === e.id}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-sys-critical-border bg-sys-critical-bg text-sys-critical-600 text-xs font-medium hover:bg-sys-critical-bg/90 disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {acknowledging === e.id ? <RotateCw className="h-3 w-3 animate-spin" /> : "Ack"}
                              </button>
                            ) : (
                              <button
                                onClick={() => setAckConfirm(e.id)}
                                disabled={acknowledging !== null}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-sys-critical-border/50 bg-transparent text-sys-critical-600 text-xs font-medium hover:bg-sys-critical-bg/10 disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                Ack
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
