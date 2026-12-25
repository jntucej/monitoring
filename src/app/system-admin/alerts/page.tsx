// src/app/system-admin/alerts/page.tsx
// Alert rules & incident management page. Consumes /api/system-admin/alerts.
// Supports creating rules, toggling enable/disable, deleting rules, and
// acknowledging active incidents via the API.

"use client";

import * as React from "react";
import { AdminPageHeader, MetricCard } from "@/components/admin/AdminPageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  Activity,
  Bell,
  AlertTriangle,
  CheckCircle,
  Plus,
  ShieldAlert,
  X,
  Trash2,
  ToggleRight,
  ToggleLeft,
  Clock,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface AlertRule {
  id: string;
  name: string;
  metric: string;
  threshold: number;
  durationMinutes: number;
  severity: "critical" | "warning" | "info";
  channel: "opsgenie" | "pagerduty" | "webhook" | "email";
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

const SEVERITIES: { value: AlertRule["severity"]; label: string }[] = [
  { value: "critical", label: "Critical" },
  { value: "warning", label: "Warning" },
  { value: "info", label: "Info" },
];

const CHANNELS: { value: AlertRule["channel"]; label: string }[] = [
  { value: "webhook", label: "Webhook" },
  { value: "email", label: "Email" },
  { value: "opsgenie", label: "OpsGenie" },
  { value: "pagerduty", label: "PagerDuty" },
];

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

  // Rule actions state
  const [creating, setCreating] = React.useState(false);
  const [togglePending, setTogglePending] = React.useState<Set<string>>(new Set());
  const [deletePending, setDeletePending] = React.useState<Set<string>>(new Set());
  const [openRuleDialog, setOpenRuleDialog] = React.useState(false);
  const [dialogMode, setDialogMode] = React.useState<"create">("create");
  const [form, setForm] = React.useState({
    name: "",
    metric: "",
    threshold: "",
    durationMinutes: "",
    severity: "critical" as AlertRule["severity"],
    channel: "webhook" as AlertRule["channel"],
    webhookUrl: "",
    enabled: true,
  });

  // New rule form fields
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
  const enabledRules = rules.filter((r) => r.enabled).length;

  async function toggleRule(id: string, enabled: boolean) {
    setTogglePending((prev) => new Set([...prev, id]));
    try {
      const res = await fetch(`/api/system-admin/alerts?id=${encodeURIComponent(id)}&enabled=${enabled}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to toggle rule");
    } finally {
      setTogglePending((prev) => { const next = new Set(prev); next.delete(id); return next; });
    }
  }

  async function deleteRule(id: string) {
    setDeletePending((prev) => new Set([...prev, id]));
    try {
      const res = await fetch(`/api/system-admin/alerts?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete rule");
    } finally {
      setDeletePending((prev) => { const next = new Set(prev); next.delete(id); return next; });
    }
  }

  async function createRule() {
    const body: Record<string, unknown> = {
      name: form.name,
      metric: form.metric,
      threshold: Number(form.threshold),
      durationMinutes: Number(form.durationMinutes),
      severity: form.severity,
      channel: form.channel,
      webhookUrl: form.webhookUrl || undefined,
      enabled: form.enabled,
    };
    setCreating(true);
    try {
      const res = await fetch("/api/system-admin/alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
      });
      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        throw new Error(errBody.error || `HTTP ${res.status}`);
      }
      setOpenRuleDialog(false);
      setForm({
        name: "", metric: "", threshold: "", durationMinutes: "",
        severity: "critical", channel: "webhook", webhookUrl: "", enabled: true,
      });
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create rule");
    } finally {
      setCreating(false);
    }
  }

  async function refresh() {
    setLoading(true);
    try {
      const res = await fetch("/api/system-admin/alerts?includeHistory=1", { cache: "no-store" });
      const json = await res.json();
      setData(json);
    } catch {
      // keep existing data on refresh failure
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="space-y-6" data-theme="sysadmin">
      <AdminPageHeader
        title="Alerts & Incident Management"
        subtitle="Alert rules, severity, delivery channels, and recent incident history. Create, toggle, and delete rules."
        breadcrumbs={[{ label: "System Admin" }, { label: "Operations" }, { label: "Alerts & Incident Management" }]}
        action={
          <Button
            onClick={() => { setDialogMode("create"); setOpenRuleDialog(true); }}
            disabled={loading}
          >
            <Plus className="h-4 w-4" /> New rule
          </Button>
        }
      />

      <section className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <MetricCard
          label="Total rules"
          value={rules.length}
          delta={`${enabledRules} enabled`}
          status={rules.length > 0 ? "healthy" : "unknown"}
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
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4" /> Alert rules
            </CardTitle>
            {loading ? (
              <Skeleton className="h-6 w-24" />
            ) : (
              <Button variant="ghost" size="sm" onClick={() => { setDialogMode("create"); setOpenRuleDialog(true); }} disabled={creating}>
                <Plus className="h-3 w-3 mr-1" /> Add rule
              </Button>
            )}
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
                    <TableHead className="text-left w-24">Every (min)</TableHead>
                    <TableHead className="text-center w-20">Severity</TableHead>
                    <TableHead className="text-center w-16">Enabled</TableHead>
                    <TableHead className="text-left w-20">Channel</TableHead>
                    <TableHead className="text-center w-16">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rules.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="font-mono text-sm">{r.name}</TableCell>
                      <TableCell className="font-mono text-xs text-sys-text-secondary">{r.metric}</TableCell>
                      <TableCell className="text-sm text-sys-text-secondary">{String(r.threshold)}</TableCell>
                      <TableCell className="text-sm text-sys-text-secondary">{r.durationMinutes}</TableCell>
                      <TableCell className="text-center">{severityBadge(r.severity)}</TableCell>
                      <TableCell className="text-center">
                        <button
                          type="button"
                          onClick={() => toggleRule(r.id, !r.enabled)}
                          disabled={togglePending.has(r.id) || loading}
                          className={cn(
                            "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium border transition-all",
                            r.enabled
                              ? "bg-sys-success-bg text-sys-success-600 border-sys-success-border/50"
                              : "bg-sys-neutral-bg text-sys-neutral-600 border-sys-neutral-border/50",
                            togglePending.has(r.id) ? "opacity-50 cursor-not-allowed" : "",
                          )}
                        >
                          {r.enabled ? <ToggleRight className="h-3 w-3" /> : <ToggleLeft className="h-3 w-3" />}
                          {r.enabled ? "On" : "Off"}
                        </button>
                      </TableCell>
                      <TableCell className="font-mono text-xs text-sys-text-secondary">{r.channel}</TableCell>
                      <TableCell className="text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => deleteRule(r.id)}
                            disabled={deletePending.has(r.id) || loading}
                            className="p-1.5 text-sys-critical-600 hover:bg-sys-critical-bg/10 rounded-md transition-colors"
                            title="Delete rule"
                          >
                            <Trash2 className={cn("h-4 w-4", deletePending.has(r.id) ? "animate-spin" : "")} />
                          </button>
                        </div>
                      </TableCell>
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
                          {h.status === "resolved" ? <CheckCircle className="h-3 w-3 mr-1" /> : <AlertTriangle className="h-3 w-3 mr-1" />}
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

      {/* Create rule dialog */}
      <div
        id="alert-rule-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="alert-rule-dialog-title"
        className={cn("fixed inset-0 z-50 flex items-center justify-center", openRuleDialog ? "" : "hidden")}
        data-theme="sysadmin"
      >
        <div className="fixed inset-0 bg-sys-surface/80 backdrop-blur-sm" onClick={() => setOpenRuleDialog(false)} />
        <div className="relative w-full max-w-lg bg-sys-surface border sysadmin-border rounded-xl shadow-lg p-6 animate-in fade-in zoom-in duration-200" data-theme="sysadmin">
          <div className="flex items-center justify-between mb-4">
            <h3 id="alert-rule-dialog-title" className="text-lg font-semibold text-sys-text-primary">Create alert rule</h3>
            <button type="button" onClick={() => setOpenRuleDialog(false)} className="text-sys-text-muted hover:text-sys-text-primary">
              <X className="h-5 w-5" />
            </button>
          </div>
          <form onSubmit={(e) => { e.preventDefault(); createRule(); }} className="space-y-4">
            <div className="grid grid-cols-1 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-medium text-sys-text-muted">Rule name</label>
                <Input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. High CPU on gate-web"
                  required
                  disabled={creating}
                  className="sysadmin-surface border sysadmin-border text-sm py-1.5 px-3 rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-sys-text-muted">Metric</label>
                <Input
                  value={form.metric}
                  onChange={(e) => setForm({ ...form, metric: e.target.value })}
                  placeholder="e.g. cpu_usage_percent"
                  required
                  disabled={creating}
                  className="sysadmin-surface border sysadmin-border text-sm py-1.5 px-3 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-sys-text-muted">Threshold</label>
                  <Input
                    type="number"
                    value={form.threshold}
                    onChange={(e) => setForm({ ...form, threshold: e.target.value })}
                    placeholder="90"
                    required
                    disabled={creating}
                    className="sysadmin-surface border sysadmin-border text-sm py-1.5 px-3 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-sys-text-muted">For (minutes)</label>
                  <Input
                    type="number"
                    value={form.durationMinutes}
                    onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })}
                    placeholder="5"
                    required
                    disabled={creating}
                    className="sysadmin-surface border sysadmin-border text-sm py-1.5 px-3 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-medium text-sys-text-muted">Severity</label>
                  <Select
                    options={SEVERITIES.map((s) => ({ value: s.value, label: s.label }))}
                    value={form.severity}
                    onChange={(v) => setForm({ ...form, severity: v as AlertRule["severity"] })}
                    disabled={creating}
                    className="sysadmin-surface border sysadmin-border text-sm py-1.5 px-3 rounded-lg"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-medium text-sys-text-muted">Channel</label>
                  <Select
                    options={CHANNELS.map((c) => ({ value: c.value, label: c.label }))}
                    value={form.channel}
                    onChange={(v) => setForm({ ...form, channel: v as AlertRule["channel"] })}
                    disabled={creating}
                    className="sysadmin-surface border sysadmin-border text-sm py-1.5 px-3 rounded-lg"
                  />
                </div>
              </div>
              {form.channel === "webhook" && (
                <div className="space-y-1">
                  <label className="text-xs font-medium text-sys-text-muted">Webhook URL</label>
                  <Input
                    value={form.webhookUrl}
                    onChange={(e) => setForm({ ...form, webhookUrl: e.target.value })}
                    placeholder="https://hooks.example.com/alerts"
                    disabled={creating}
                    className="sysadmin-surface border sysadmin-border text-sm py-1.5 px-3 rounded-lg"
                  />
                </div>
              )}
              <div className="flex items-center gap-2">
                <input
                  id="rule-enabled"
                  type="checkbox"
                  checked={form.enabled}
                  onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
                  disabled={creating}
                  className="rounded border-sys-border bg-sys-surface text-sys-primary focus:ring-sys-primary"
                />
                <label htmlFor="rule-enabled" className="text-sm text-sys-text-secondary">Enabled</label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="secondary" onClick={() => setOpenRuleDialog(false)} disabled={creating}>
                  Cancel
                </Button>
                <Button type="submit" disabled={creating || !form.name || !form.metric || !form.threshold || !form.durationMinutes}>
                  {creating ? <Clock className="h-4 w-4 animate-spin mr-2" /> : null}Create rule
                </Button>
              </div>
            </div>
          </form>
        </div>
      </div>

      {error && (
        <div className="p-4 rounded-lg bg-sys-critical-bg/10 border border-sys-critical-border/30 text-sys-critical-600 text-sm">
          {error}
        </div>
      )}
    </section>
  );
}
