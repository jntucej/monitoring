"use client";

import { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RefreshCw, Loader2, Activity } from "lucide-react";
import { useUIStore } from "@/stores/uiStore";

interface MetricRow {
  status: string;
  count: number;
}

export default function AdminMonitoringPage() {
  const { addToast } = useUIStore();
  const [health, setHealth] = useState<MetricRow[]>([]);
  const [alerts, setAlerts] = useState<MetricRow[]>([]);
  const [activity, setActivity] = useState<MetricRow[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/monitoring");
      const body = await res.json().catch(() => null);
      if (res.ok && body?.success) {
        const payload = body.data ?? body;
        setHealth(payload.health ?? []);
        setAlerts(payload.alerts ?? []);
        setActivity(payload.activity ?? []);
      } else {
        setHealth([]); setAlerts([]); setActivity([]);
      }
    } catch {
      addToast({ variant: "error", title: "Load failed", message: "Could not load monitoring overview." });
      setHealth([]); setAlerts([]); setActivity([]);
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
      <PageHeader
        title="Monitoring"
        subtitle="System health, active alerts, and recent activity summary"
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <WidgetBoundary title="Health Checks">
          <div className="rounded-lg border border-border bg-bg-surface p-4">
            {loading ? (
              <div className="flex items-center gap-2 text-sm text-text-muted">
                <Loader2 className="size-4 animate-spin" /> Loading…
              </div>
            ) : health.length === 0 ? (
              <p className="text-sm text-text-muted">No health data.</p>
            ) : (
              <div className="space-y-2">
                {health.map((h) => (
                  <div key={h.status} className="flex justify-between">
                    <span className="text-sm text-text-muted">{h.status}</span>
                    <Badge variant={h.status === "healthy" ? "success" : "error"}>
                      {h.count}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        </WidgetBoundary>

        <WidgetBoundary title="Active Alerts">
          <div className="rounded-lg border border-border bg-bg-surface p-4">
            {loading ? (
              <div className="flex items-center gap-2 text-sm text-text-muted">
                <Loader2 className="size-4 animate-spin" /> Loading…
              </div>
            ) : alerts.length === 0 ? (
              <p className="text-sm text-text-muted">No active alerts.</p>
            ) : (
              <div className="space-y-2">
                {alerts.map((a) => (
                  <div key={a.status} className="flex justify-between">
                    <span className="text-sm text-text-muted">{a.status}</span>
                    <Badge variant="error">{a.count}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        </WidgetBoundary>

        <WidgetBoundary title="Recent Activity (24h)">
          <div className="rounded-lg border border-border bg-bg-surface p-4">
            {loading ? (
              <div className="flex items-center gap-2 text-sm text-text-muted">
                <Loader2 className="size-4 animate-spin" /> Loading…
              </div>
            ) : activity.length === 0 ? (
              <p className="text-sm text-text-muted">No recent activity.</p>
            ) : (
              <div className="space-y-2">
                {activity.map((a) => (
                  <div key={a.status} className="flex justify-between">
                    <span className="text-sm text-text-muted">{a.status}</span>
                    <Badge variant="error">{a.count}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        </WidgetBoundary>
      </div>

      <div className="mt-4 flex gap-2">
        <Button variant="ghost" onClick={load} disabled={loading}>
          <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>
    </div>
  );
}
