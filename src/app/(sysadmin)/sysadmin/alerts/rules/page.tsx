"use client";


import { useEffect, useState } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { useAuthStore } from "@/stores/authStore";
import { useUIStore } from "@/stores/uiStore";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Modal } from "@/components/ui/modal";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Bell, Plus, RefreshCw, AlertTriangle, ShieldAlert } from "lucide-react";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

interface AlertRule {
  id: string;
  name: string;
  metric: string;
  threshold: number;
  durationMinutes: number;
  severity: "critical" | "warning" | "info";
  channel: "opsgenie" | "pagerduty" | "webhook" | "email";
  enabled: boolean;
}

interface AlertHistoryItem {
  id: string;
  ruleName: string;
  metric: string;
  severity: string;
  message: string;
  triggeredAt: string;
}

export default function AlertRulesPage() {
  const { user, token } = useAuthStore();
  const sessionToken = user?.currentSessionToken || token;
  const { addToast } = useUIStore();

  const [rules, setRules] = useState<AlertRule[]>([]);
  const [history, setHistory] = useState<AlertHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    metric: "",
    threshold: "",
    durationMinutes: "5",
    severity: "warning",
    channel: "opsgenie",
  });

  const getHeaders = () => {
    const h: Record<string, string> = { "Content-Type": "application/json" };
    if (token) h["Authorization"] = `Bearer ${token}`;
    if (sessionToken) h["X-Session-Token"] = sessionToken;
    return h;
  };

  const fetchAlerts = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/alerts/rules", { headers: getHeaders() });
      const json = await res.json();
      if (res.ok && json.success && json.data) {
        setRules(json.data.rules || []);
        setHistory(json.data.history || []);
      }
    } catch {
      addToast({ variant: "error", title: "Error", message: "Failed to load rules" });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchAlerts(); }, []);

  const handleToggle = async (id: string, enabled: boolean) => {
    try {
      const res = await fetch("/api/admin/alerts/rules", { method: "PATCH", headers: getHeaders(), body: JSON.stringify({ id, enabled: !enabled }) });
      const json = await res.json();
      if (json.success) {
        addToast({ variant: "success", title: "Rule Updated", message: `Rule ${!enabled ? "enabled" : "disabled"}.` });
        setRules((prev) => prev.map((r) => (r.id === id ? { ...r, enabled: !enabled } : r)));
      }
    } catch (e) {
      addToast({ variant: "error", title: "Error", message: `Failed to toggle rule: ${e instanceof Error ? e.message : "network error"}` });
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/alerts/rules", { method: "POST", headers: getHeaders(), body: JSON.stringify(formData) });
      const json = await res.json();
      if (json.success) {
        addToast({ variant: "success", title: "Rule Created", message: `Created '${formData.name}'.` });
        setIsModalOpen(false);
        fetchAlerts();
      } else { addToast({ variant: "error", title: "Error", message: json.error?.message || "Failed to create" }); }
    } catch (e) {
      addToast({ variant: "error", title: "Error", message: `Failed to create rule: ${e instanceof Error ? e.message : "network error"}` });
    } finally { setSaving(false); }
  };

  return (
    <AuthGuard allowedRoles={["sysadmin", "admin"]}>
      <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
      <ContextSituationBar
        roleLabel="System Admin"
        contextLabel="Alert Rules Management"
        purpose="Configure automated threshold monitors, breach duration triggers, and notification routing channels across campus telemetry."
        statusSummary={`${rules.filter((r) => r.enabled).length} active alert rules monitoring campus systems and dispatching to configured on-call channels.`}
        why="Well-tuned thresholds ensure critical service degradations and security anomalies alert the on-call team without notification fatigue."
        primaryAction={{ label: "Live Alerts Feed", href: "/sysadmin/alerts" }}
        secondaryAction={{ label: "Autonomous Sweeps", href: "/sysadmin/autonomous" }}
      />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <Bell className="w-5 h-5 text-action-warning" /> Alert Rules Management
            </p>
            <p className="text-sm text-text-muted">Configure real-time monitoring and threshold alerts.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={fetchAlerts} variant="secondary" size="sm" className="gap-2 min-h-11"><RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} /> Refresh</Button>
            <Button onClick={() => setIsModalOpen(true)} variant="primary" size="sm" className="gap-2 min-h-11"><Plus className="w-4 h-4" /> Create Rule</Button>
          </div>
        </div>
        <Card className="border">
          <CardHeader><CardTitle className="text-lg flex items-center gap-2"><ShieldAlert className="w-5 h-5 text-action-primary" /> Active Alert Rules</CardTitle></CardHeader>
          <CardContent>
            {loading ? <div className="py-6 text-center text-xs">Loading rules...</div> : rules.length === 0 ? <div className="py-6 text-center text-xs">No alert rules created yet.</div> : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left min-w-[650px]">
                  <thead className="bg-bg-elevated dark:bg-bg-elevated/50 text-text-muted">
                    <tr>
                      <th className="p-3">Name</th>
                      <th className="p-3">Metric</th>
                      <th className="p-3">Threshold</th>
                      <th className="p-3">Severity</th>
                      <th className="p-3">Channel</th>
                      <th className="p-3">Enabled</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {rules.map((rule) => (
                      <tr key={rule.id}>
                        <td className="p-3 font-semibold">{rule.name}</td>
                        <td className="p-3 font-mono text-xs text-text-muted">{rule.metric}</td>
                        <td className="p-3 font-mono text-xs">
                          &gt; {rule.threshold} / {rule.durationMinutes}m
                        </td>
                        <td className="p-3">
                          <Badge
                            variant={
                              rule.severity === "critical"
                                ? "error"
                                : rule.severity === "warning"
                                ? "dayout"
                                : "leave"
                            }
                          >
                            {rule.severity.toUpperCase()}
                          </Badge>
                        </td>
                        <td className="p-3 font-mono text-xs capitalize text-action-info">{rule.channel}</td>
                        <td className="p-3">
                          <Badge variant={rule.enabled ? "success" : "offline"}>
                            {rule.enabled ? "ACTIVE" : "DISABLED"}
                          </Badge>
                        </td>
                        <td className="p-3 text-right">
                          <Button
                            variant={rule.enabled ? "secondary" : "primary"}
                            size="sm"
                            className="text-xs py-1 h-5"
                            onClick={() => handleToggle(rule.id, rule.enabled)}
                          >
                            {rule.enabled ? "Disable" : "Enable"}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border mt-6">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-action-warning" /> Operational Alert Event History
            </CardTitle>
            <Button variant="ghost" size="sm" onClick={fetchAlerts} className="gap-1 text-xs">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh Log
            </Button>
          </CardHeader>
          <CardContent>
            {history.length === 0 ? (
              <div className="py-6 text-center text-xs text-text-muted">No alert trigger events logged in this period.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-bg-elevated dark:bg-bg-elevated/50 text-text-muted">
                    <tr>
                      <th className="p-3">Rule Name</th>
                      <th className="p-3">Metric</th>
                      <th className="p-3">Severity</th>
                      <th className="p-3">Trigger Message</th>
                      <th className="p-3">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {history.map((h) => (
                      <tr key={h.id}>
                        <td className="p-3 font-semibold">{h.ruleName}</td>
                        <td className="p-3 font-mono text-xs text-text-muted">{h.metric}</td>
                        <td className="p-3">
                          <Badge variant={h.severity === "critical" ? "error" : "dayout"}>{h.severity.toUpperCase()}</Badge>
                        </td>
                        <td className="p-3 text-xs text-text-primary">{h.message}</td>
                        <td className="p-3 text-xs font-mono text-text-muted">
                          {new Date(h.triggeredAt).toLocaleString("en-IN")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Create Alert Rule">
          <form onSubmit={handleCreate} className="space-y-4">
            <Input label="Rule Name" value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} required />
            <Input label="Metric Token" value={formData.metric} onChange={(e) => setFormData({ ...formData, metric: e.target.value })} required />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1 uppercase text-text-muted">Severity</label>
                <Select
                  options={[
                    { value: "critical", label: "Critical" },
                    { value: "warning", label: "Warning" },
                    { value: "info", label: "Info" },
                  ]}
                  value={formData.severity}
                  onChange={(val) => setFormData({ ...formData, severity: val as "critical" | "warning" | "info" })}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1 uppercase text-text-muted">Channel</label>
                <Select
                  options={[
                    { value: "opsgenie", label: "OpsGenie" },
                    { value: "pagerduty", label: "PagerDuty" },
                    { value: "webhook", label: "Webhook" },
                    { value: "email", label: "Email" },
                  ]}
                  value={formData.channel}
                  onChange={(val) => setFormData({ ...formData, channel: val as "opsgenie" | "pagerduty" | "webhook" | "email" })}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input label="Threshold" type="number" value={formData.threshold} onChange={(e) => setFormData({ ...formData, threshold: e.target.value })} required />
              <Input label="Window (Mins)" type="number" value={formData.durationMinutes} onChange={(e) => setFormData({ ...formData, durationMinutes: e.target.value })} required />
            </div>
            <div className="surface-card flex justify-end gap-2 pt-4">
              <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>Cancel</Button>
              <Button type="submit" variant="primary" loading={saving}>Save Rule</Button>
            </div>
          </form>
        </Modal>
      </div>
    </AuthGuard>
  );
}
