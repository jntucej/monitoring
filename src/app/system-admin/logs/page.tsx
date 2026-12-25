// src/app/system-admin/logs/page.tsx
// Centralized audit logs page. Consumes /api/system-admin/logs with optional
// ?action=, ?userId=, ?limit=, ?offset= query params.

"use client";

import * as React from "react";
import { AdminPageHeader, MetricCard } from "@/components/admin/AdminPageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Activity, ScrollText, AlertCircle, CheckCircle, Download } from "lucide-react";
import { cn } from "@/lib/utils";

interface AuditLog {
  id: string | null;
  action: string;
  userId: string | null;
  userName: string;
  userRole: string;
  details: Record<string, any> | null;
  ipAddress: string | null;
  userAgent: string | null;
  timestamp: string | null;
}

interface LogsData {
  available: boolean;
  source: string;
  error?: string;
  count: number;
  limit: number;
  offset: number;
  logs: AuditLog[];
}

function actionSeverity(action: string) {
  const a = action.toUpperCase();
  if (a.includes("FAILED") || a.includes("DENIED") || a.includes("REJECTED")) return "critical";
  if (a.includes("CHANGED") || a.includes("UPDATED") || a.includes("CREATED")) return "degraded";
  return "info";
}

export default function LogsPage() {
  const [q, setQ] = React.useState("");
  const [data, setData] = React.useState<LogsData | undefined>(undefined);
  const [error, setError] = React.useState<string | undefined>(undefined);
  const [loading, setLoading] = React.useState(true);
  const [exporting, setExporting] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams();
    if (q) params.set("action", q);
    params.set("limit", "100");
    fetch(`/api/system-admin/logs?${params.toString()}`, { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => { if (!cancelled) setData(json); })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load logs"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [q]);

  const handleExport = async () => {
    setExporting(true);
    const params = new URLSearchParams();
    if (q) params.set("action", q);
    params.set("format", "csv");
    try {
      const res = await fetch(`/api/system-admin/logs?${params.toString()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = res.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] ?? "audit_logs.csv";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setExporting(false);
    }
  };

  return (
    <section className="space-y-6" data-theme="sysadmin">
      <AdminPageHeader
        title="Audit Logs"
        subtitle="Centralized audit trail of admin actions from the audit_logs table."
        breadcrumbs={[{ label: "System Admin" }, { label: "Security Ops" }, { label: "Audit Logs" }]}
        action={
          <form onSubmit={(e) => { e.preventDefault(); }} className="flex w-80 gap-2 items-end">
            <input
              className="sysadmin-surface border sysadmin-border text-sm py-1.5 px-3 rounded-lg w-full focus:outline-none focus:ring-1 focus:ring-sys-primary"
              placeholder="Filter by action..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <button
              type="button"
              onClick={handleExport}
              disabled={exporting || loading || !data?.available || data?.logs.length === 0}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-sys-neutral-border bg-transparent text-sys-text-muted font-medium hover:bg-sys-surface-hover disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {exporting ? <Download className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />} Export CSV
            </button>
          </form>
        }
      />

      <section className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <MetricCard
          label="Total logs"
          value={data?.count ?? 0}
          status={loading || !data ? "unknown" : "healthy"}
          trend="neutral"
          icon={ScrollText}
        />
        <MetricCard
          label="Available"
          value={data?.available ? "Yes" : "No"}
          status={loading || !data ? "unknown" : data.available ? "healthy" : "critical"}
          trend="neutral"
          icon={CheckCircle}
        />
        <MetricCard
          label="Source"
          value={data?.source ?? "—"}
          status={loading || !data ? "unknown" : data.error ? "critical" : "healthy"}
          trend="neutral"
          icon={Activity}
        />
        <MetricCard
          label="Shown"
          value={data?.logs.length ?? 0}
          status="healthy"
          trend="neutral"
          icon={AlertCircle}
        />
      </section>

      <Card className="border sysadmin-border bg-sys-surface">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ScrollText className="h-4 w-4" /> Audit trail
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
          ) : !data?.available ? (
            <div className="p-4 rounded-lg bg-sys-neutral-bg/10 border border-sys-neutral-border/30 text-sys-neutral-600 text-sm">
              {data?.error || "Audit logs unavailable. The audit_logs table may not exist."}
            </div>
          ) : data?.logs.length === 0 ? (
            <div className="p-4 text-center text-sys-text-muted">
              No audit logs found. Try a different action filter or check that public.audit_logs exists.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-left w-20">Action</TableHead>
                  <TableHead className="text-left w-32">User</TableHead>
                  <TableHead className="text-left w-24">Role</TableHead>
                  <TableHead className="text-left w-24">IP</TableHead>
                  <TableHead className="text-left w-24">Timestamp</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.logs.map((l) => (
                  <TableRow key={l.id ?? l.timestamp}>
                    <TableCell className="font-mono text-xs text-sys-text-secondary">
                      {l.action} <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${actionSeverity(l.action) === "critical" ? "bg-sys-critical-bg/20 text-sys-critical-600" : actionSeverity(l.action) === "degraded" ? "bg-sys-warning-bg/20 text-sys-warning-600" : "bg-sys-neutral-bg/20 text-sys-neutral-600"}`}>{actionSeverity(l.action)}</span>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{l.userName}</TableCell>
                    <TableCell className="font-mono text-xs text-sys-text-secondary">{l.userRole}</TableCell>
                    <TableCell className="font-mono text-xs text-sys-text-secondary">{l.ipAddress ?? "—"}</TableCell>
                    <TableCell className="font-mono text-xs">{l.timestamp ?? "—"}</TableCell>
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
