// src/app/system-admin/alerts/page.tsx
// Alert rules & incident history page. Consumes /api/system-admin/alerts.

"use client";

import * as React from "react";
import { AdminPageHeader, MetricCard } from "@/components/admin/AdminPageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Activity, Bell, AlertTriangle, CheckCircle, Plus, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";

interface AlertRule {
  id: string;
  name: string;
  metric: string;
  threshold: number;
  durationMinutes: number;
  severity: string;
  channel: string;
  webhookUrl: string | null;
  enabled: boolean;
  createdAt: string;
}

interface AlertHistoryItem {
  id: string;
  ruleId: string;
  ruleName: string;
  severity: string;
  message: string;
  triggeredAt: string;
  status: "active" | "resolved";
}

interface AlertsData {
  rules: AlertRule[];
  history: AlertHistoryItem[];
  source: string;
  rulesError?: string;
  historyError?: string;
}

function severityBadge(sev: string) {
  const cfg: Record<string, string> = {
    critical: "bg-sys-critical-bg text-sys-critical-600 border-sys-critical-border/50",
    high: "bg-sys-warning-bg text-sys-warning-600 border-sys-warning-border/50",
    medium: "bg-sys-primary-bg text-sys-primary-600 border-sys-primary-border/50",
    low: "bg-sys-neutral-bg text-sys-neutral-600 border-sys-neutral-border/50",
    warning: "bg-sys-warning-bg text-sys-warning-600 border-sys-warning-border/50",
    info: "bg-sys-neutral-bg text-sys-neutral-600 border-sys-neutral-border/50",
  };
  const base = "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border";
  return <span className={cn(base, cfg[sev.toLowerCase()] || "bg-sys-neutral-bg text-sys-neutral-600 border-sys-neutral-border/50")}>{sev}</span>;
}

export default function AlertsPage() {
  const [data, setData] = React.useState<AlertsData | undefined>(undefined);
  const [error, setError] = React.useState<string | undefined>(undefined);
  const [loading, setLoading] = React.useState(true);

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/system-admin/alerts?includeHistory=1", { cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => { if (!cancelled) setData(json); })
      .catch((err) => { if (!cancelled) setError(err instanceof Error ? err.message : "Failed to load alerts"); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const rules = data?.rules ?? [];
  const history = data?.history ?? [];
  const activeCount = history.filter((h) => h.status === "active").length;
  const criticalCount = history.filter((h) => h.severity.toLowerCase() === "critical").length;

  return (
    <section className="space-y-6" data-theme="sysadmin">
      <AdminPageHeader
        title="Alerts & Incident Management"
        subtitle="Alert rules, severity, delivery channels, and recent incident history."
        breadcrumbs={[{ label: "System Admin" }, { label: "Operations" }, { label: "Alerts & Incident Management" }]}
        action={
          <button type="button" className="inline-flex items-center gap-2 sysadmin-surface border sysadmin-border px-3 py-1.5 rounded-lg text-sm font-medium transition-colors hover:bg-sys-surface-hover">
            <Plus className="h-4 w-4" /> New rule
          </button>
        }
      />

      <section className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <MetricCard
          label="Total rules"
          value={rules.length}
          status="healthy"
          trend="neutral"
          icon={ShieldAlert}
        />
        <MetricCard
          label="Active incidents"
          value={activeCount}
          status={activeCount > 0 ? "critical" : "healthy"}
          trend="neutral"
          icon={Bell}
        />
        <MetricCard
          label="Critical"
          value={criticalCount}
          status={criticalCount > 0 ? "critical" : "healthy"}
          trend="neutral"
          icon={AlertTriangle}
        />
        <MetricCard
          label="Source"
          value={data?.source ?? "—"}
          status={loading || !data ? "unknown" : data.rulesError ? "critical" : "healthy"}
          trend="neutral"
          icon={Activity}
        />
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="border sysadmin-border bg-sys-surface">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4" /> Alert rules
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {loading ? (
              <div className="h-40 flex items-center justify-center">
                <Skeleton className="h-8 w-32" />
              </div>
            ) : data?.rulesError ? (
              <div className="p-4 rounded-lg bg-sys-critical-bg/10 border border-sys-critical-border/30 text-sys-critical-600 text-sm">
                {data.rulesError}
              </div>
            ) : rules.length === 0 ? (
              <div className="p-4 text-center text-sys-text-muted">
                No alert rules defined. Create one to start receiving incident notifications.
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-left">Name</TableHead>
                    <TableHead className="text-left w-32">Metric</TableHead>
                    <TableHead className="text-left w-20">Threshold</TableHead>
                    <TableHead className="text-center w-20">Severity</TableHead>
                    <TableHead className="text-center w-16">Enabled</TableHead>
                    <TableHead className="text-left w-20">Channel</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rules.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-sm">{r.name}</TableCell>
                      <TableCell className="font-mono text-xs text-sys-text-secondary">{r.metric}</TableCell>
                      <TableCell className="text-sm text-sys-text-secondary">{String(r.threshold)}</TableCell>
                      <TableCell className="text-center">{severityBadge(r.severity)}</TableCell>
                      <TableCell className="text-center">
                        <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", r.enabled ? "bg-sys-success-bg text-sys-success-600 border-sys-success-border/50" : "bg-sys-neutral-bg text-sys-neutral-600 border-sys-neutral-border/50")}>
                          {r.enabled ? "On" : "Off"}
                        </span>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-sys-text-secondary">{r.channel}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <Card className="border sysadmin-border bg-sys-surface">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-4 w-4" /> Incident history
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {loading ? (
              <div className="h-40 flex items-center justify-center">
                <Skeleton className="h-8 w-32" />
              </div>
            ) : data?.historyError ? (
              <div className="p-4 rounded-lg bg-sys-critical-bg/10 border border-sys-critical-border/30 text-sys-critical-600 text-sm">
                {data.historyError}
              </div>
            ) : history.length === 0 ? (
              <div className="p-4 text-center text-sys-text-muted">No incident history recorded.</div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-left w-24">Severity</TableHead>
                    <TableHead className="text-left">Rule / message</TableHead>
                    <TableHead className="text-left w-24">Triggered</TableHead>
                    <TableHead className="text-center w-20">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {history.map((h) => (
                    <TableRow key={h.id}>
                      <TableCell>{severityBadge(h.severity)}</TableCell>
                      <TableCell className="font-mono text-sm">{h.ruleName}</TableCell>
                      <TableCell className="font-mono text-xs text-sys-text-secondary">{h.triggeredAt}</TableCell>
                      <TableCell className="text-center">
                        <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border", h.status === "resolved" ? "bg-sys-success-bg text-sys-success-600 border-sys-success-border/50" : "bg-sys-critical-bg text-sys-critical-600 border-sys-critical-border/50")}>
                          {h.status}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </section>

      {data?.rulesError && (
        <div className="p-4 rounded-lg bg-sys-critical-bg/10 border border-sys-critical-border/30 text-sys-critical-600 text-sm">
          Alert rules table unavailable: {data.rulesError}. Incident management is read-only until the
          public.alert_rules table exists.
        </div>
      )}
    </section>
  );
}
