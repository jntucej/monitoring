// src/app/system-admin/runbooks/page.tsx
// Human-readable incident response runbooks. Static guidance, no backend source required.

"use client";

import * as React from "react";
import { AdminPageHeader, MetricCard } from "@/components/admin/AdminPageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Play, Clock, ShieldAlert, FileText, RefreshCw, ChevronDown, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

type Severity = "critical" | "high" | "medium" | "low";

interface Step {
  step: number;
  title: string;
  body: string;
  duration?: string;
  command?: string;
}

interface Runbook {
  id: string;
  title: string;
  severity: Severity;
  summary: string;
  steps: Step[];
  references: string[];
  lastUpdated: string;
}

const RUNBOOKS: Runbook[] = [
  {
    id: "high-cpu",
    title: "High CPU usage on app nodes",
    severity: "high",
    summary: "CPU sustained above threshold across one or more app nodes; user-facing latency may rise.",
    lastUpdated: "2024-01-15",
    references: ["Prometheus: node_cpu_seconds_total", "Kubernetes: kubectl top nodes"],
    steps: [
      { step: 1, title: "Confirm the symptom", body: "Check the Containers page for nodes/container CPU above 80% for 5+ minutes. Correlate with API-observability p50 latency spikes." },
      { step: 2, title: "Identify the consumer", body: "Run `kubectl top pods -n app` to find the pod consuming the most CPU. Inspect recent deploys for regressions." },
      { step: 3, title: "Mitigate", body: "If a single pod is hot, cordon and drain the node or scale replicas horizontally to spread load. If cluster-wide, consider scaling up node pool." },
      { step: 4, title: "Verify", body: "Confirm CPU drops below 70% and p50 latency returns to baseline. Monitor for 15 minutes before closing." },
    ],
  },
  {
    id: "database-connections",
    title: "Postgres connection exhaustion",
    severity: "critical",
    summary: "Active Postgres connections approaching `max_connections`; new queries may be rejected.",
    lastUpdated: "2024-01-10",
    references: ["pg_stat_activity", "RDS/Postgres max_connections"],
    steps: [
      { step: 1, title: "Confirm the symptom", body: "Check the Database page: `utilization` near 100% or `active` connections climbing. Look for long-running transactions." },
      { step: 2, title: "Identify the consumer", body: "Query `pg_stat_activity` ordered by `query_start` desc to find long-running or idle-in-transaction sessions." },
      { step: 3, title: "Mitigate", body: "Terminate idle-in-transaction sessions (`SELECT pg_terminate_backend(pid)`). If a runaway query is blocking, cancel it (`pg_cancel_backend`). Consider raising `max_connections` via connection pooling (PgBouncer)." },
      { step: 4, title: "Verify", body: "Confirm active connections fall below 80% of `max_connections` and new queries succeed. Monitor for 30 minutes." },
    ],
  },
  {
    id: "worker-failures",
    title: "Scheduled worker job failures",
    severity: "medium",
    summary: "One or more scheduled jobs (`public.scheduled_jobs`) are failing repeatedly or missing runs.",
    lastUpdated: "2024-01-08",
    references: ["Workers page", "public.scheduled_jobs", "Worker logs"],
    steps: [
      { step: 1, title: "Confirm the symptom", body: "Open the Workers page and filter to `failed` status. Note job names and last error messages." },
      { step: 2, title: "Identify the cause", body: "Check worker logs for the failing job. Common causes: DB connectivity, expired credentials, downstream API rate limits." },
      { step: 3, title: "Mitigate", body: "Manually re-trigger the job if safe. Fix the root cause (rotate credentials, adjust schedule, add retries) and redeploy the worker." },
      { step: 4, title: "Verify", body: "Confirm the next scheduled run completes with `success` status. Monitor for 2 cycles." },
    ],
  },
  {
    id: "storage-full",
    title: "Storage nearing capacity",
    severity: "high",
    summary: "Storage inventory reports disk usage above 85%; backups may fail and writes may be rejected.",
    lastUpdated: "2024-01-12",
    references: ["Storage page", "public.storage_inventory", "Backup coverage"],
    steps: [
      { step: 1, title: "Confirm the symptom", body: "Check the Storage page for volumes above 85% utilization. Verify backup coverage is current for affected volumes." },
      { step: 2, title: "Identify the consumer", body: "Identify large directories/logs growing unbounded. Rotate or archive old logs; move cold data to cheaper storage tier." },
      { step: 3, title: "Mitigate", body: "Expand volume if supported, or offload data. Ensure backup coverage remains intact during the operation." },
      { step: 4, title: "Verify", body: "Confirm utilization below 80% and the next backup completes successfully." },
    ],
  },
  {
    id: "security-alert",
    title: "IDS / security event",
    severity: "critical",
    summary: "ServerGuard IDS reported a potential intrusion or anomalous traffic pattern.",
    lastUpdated: "2024-01-03",
    references: ["Security page", "ServerGuard IDS", "Audit logs"],
    steps: [
      { step: 1, title: "Confirm the symptom", body: "Open the Security page. Review recent IDS alerts and correlated entries in the Logs / audit trail." },
      { step: 2, title: "Contain", body: "If a host or IP is confirmed malicious, block it at the firewall/WAF and isolate the affected node from the network." },
      { step: 3, title: "Investigate", body: "Pull audit logs around the event time. Identify affected accounts, accessed resources, and lateral movement indicators." },
      { step: 4, title: "Verify", body: "Confirm no new alerts for 1 hour, affected services restored, and a post-incident review scheduled." },
    ],
  },
  {
    id: "api-errors",
    title: "API error rate spike",
    severity: "high",
    summary: "Per-endpoint error rate or p50 latency elevated beyond baseline.",
    lastUpdated: "2024-01-14",
    references: ["API observability page", "Prometheus: rate(http_requests_total{status=~\"5..\"})"],
    steps: [
      { step: 1, title: "Confirm the symptom", body: "Open the API observability page. Identify endpoints with elevated error rate or p50 latency." },
      { step: 2, title: "Identify the cause", body: "Check dependent services (database, workers, storage) for correlated degradation. Review recent deploys for regressions." },
      { step: 3, title: "Mitigate", body: "Roll back the offending deploy if correlated. Enable circuit breakers or rate limiting for the affected endpoint to protect dependents." },
      { step: 4, title: "Verify", body: "Confirm error rate and p50 latency return to baseline. Monitor for 15 minutes." },
    ],
  },
];

function severityBadge(sev: Severity) {
  const cfg: Record<Severity, string> = {
    critical: "bg-sys-critical-bg text-sys-critical-600 border-sys-critical-border/50",
    high: "bg-sys-warning-bg text-sys-warning-600 border-sys-warning-border/50",
    medium: "bg-sys-primary-bg text-sys-primary-600 border-sys-primary-border/50",
    low: "bg-sys-neutral-bg text-sys-neutral-600 border-sys-neutral-border/50",
  };
  return (
    <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border uppercase tracking-tighter", cfg[sev])}>
      {sev}
    </span>
  );
}

export default function RunbooksPage() {
  const [open, setOpen] = React.useState<string | null>(RUNBOOKS[0]?.id ?? null);

  return (
    <section className="space-y-6" data-theme="sysadmin">
      <AdminPageHeader
        title="Runbooks"
        subtitle="Human-readable incident response guides for common alerts and operational scenarios."
        breadcrumbs={[{ label: "System Admin" }, { label: "Operations" }, { label: "Runbooks" }]}
        action={
          <button type="button" className="inline-flex items-center gap-2 sysadmin-surface border sysadmin-border px-3 py-1.5 rounded-lg text-sm font-medium transition-colors hover:bg-sys-surface-hover">
            <FileText className="h-4 w-4" /> View all guides
          </button>
        }
      />

      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <MetricCard label="Runbooks" value={RUNBOOKS.length} status="healthy" trend="neutral" icon={FileText} />
        <MetricCard
          label="Critical"
          value={RUNBOOKS.filter((r) => r.severity === "critical").length}
          status={RUNBOOKS.some((r) => r.severity === "critical") ? "critical" : "healthy"}
          trend="neutral"
          icon={AlertTriangle}
        />
        <MetricCard
          label="High"
          value={RUNBOOKS.filter((r) => r.severity === "high").length}
          status={RUNBOOKS.some((r) => r.severity === "high") ? "degraded" : "healthy"}
          trend="neutral"
          icon={AlertTriangle}
        />
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card className="border sysadmin-border bg-sys-surface h-full">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4" /> All runbooks
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {RUNBOOKS.map((rb) => {
              const isOpen = open === rb.id;
              return (
                <Card key={rb.id} className="border sysadmin-border bg-sys-surface p-3">
                  <CardHeader className="flex items-center justify-between p-0 mb-1">
                    <button
                      type="button"
                      onClick={() => setOpen(isOpen ? null : rb.id)}
                      className="w-full flex items-center justify-between gap-2 text-left text-sm font-medium text-sys-text-primary hover:bg-sys-surface-hover rounded-lg p-2 transition-colors"
                    >
                      <div className="flex items-center gap-2">
                        {isOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        <span className="truncate">{rb.title}</span>
                        <Badge variant="error" className="text-sys-critical-600 border-sys-critical-border/30 bg-sys-critical-bg/5">
                          {rb.severity}
                        </Badge>
                      </div>
                    </button>
                  </CardHeader>
                  {isOpen && (
                    <div className="pt-2 border-t sysadmin-border/30 space-y-2">
                      <p className="text-sm text-sys-text-secondary">{rb.summary}</p>
                      <div className="space-y-1 pt-1">
                        <span className="text-xs font-medium text-sys-text-muted">Steps</span>
                        {rb.steps.map((s) => (
                          <div key={s.step} className="flex gap-2">
                            <span className="text-xs font-mono text-sys-text-muted shrink-0">{s.step}.</span>
                            <p className="text-sm text-sys-text-secondary">{s.body}</p>
                          </div>
                        ))}
                      </div>
                      <div className="flex items-center gap-1 pt-2 border-t sysadmin-border/20">
                        <span className="text-xs text-sys-text-muted">Last updated: {rb.lastUpdated}</span>
                        <RefreshCw className="h-3 w-3 text-sys-text-muted" />
                        <div className="flex gap-1 text-xs">
                          {rb.references.map((ref) => (
                            <Badge key={ref} variant="error" className="text-sys-critical-600 border-sys-critical-border/30 bg-sys-critical-bg/5">
                              {ref}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </Card>
              );
            })}
          </CardContent>
        </Card>

        <Card className="border sysadmin-border bg-sys-surface h-full">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4" /> How to use
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-3 text-sm text-sys-text-secondary">
              <p>
                Runbooks are static operational guidance maintained alongside the system. They are not tied
                to a live backend — open the matching guide when an alert fires and follow the numbered steps.
              </p>
              <p>
                Each runbook lists severity, a short summary, ordered response steps with optional commands
                and estimated durations. Use the references to correlate with live telemetry on other
                sysadmin pages.
              </p>
            </div>
          </CardContent>
        </Card>
      </section>
      </section>
      )
}
