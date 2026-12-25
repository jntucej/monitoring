"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Activity } from "lucide-react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { WidgetLoading } from "@/components/shared/LoadingStates";
import { HealthDashboard } from "@/components/admin/HealthDashboard";
import { getAuthHeaders } from "@/lib/utils";
import { usePolling } from "@/hooks/usePolling";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

type ComponentStatus = "healthy" | "degraded" | "unhealthy" | "unknown";

interface HealthSnapshot {
  status: ComponentStatus;
  components: {
    database: { status: ComponentStatus; latency?: number };
    redis?: { status: ComponentStatus; latency?: number };
    gateways: { status: ComponentStatus; online?: number; offline?: number; total?: number };
  };
}

const DOT: Record<ComponentStatus, string> = {
  healthy: "bg-action-success",
  degraded: "bg-action-warning",
  unhealthy: "bg-action-danger",
  unknown: "bg-bg-elevated",
};

function StatusDot({ status, label, detail }: { status: ComponentStatus; label: string; detail?: string }) {
  // A status pill: dot + label + optional detail. No banner is embedded —
  // a compact status indicator must not render its own ContextSituationBar
  // (that previously produced 3 stacked context banners, one per pill).
  return (
    <div className="surface-card flex items-center gap-2 bg-bg-surface px-3 py-2">
      <span className={`size-2 rounded-full ${DOT[status]} ${status === "healthy" ? "animate-pulse" : ""}`} />
      <div>
        <p className="text-xs font-medium text-text-primary">{label}</p>
        {detail && <p className="text-xs text-text-muted">{detail}</p>}
      </div>
    </div>
  );
}

function HealthSnapshotBar() {
  const [snap, setSnap] = useState<HealthSnapshot | null>(null);
  const [loading, setLoading] = useState(true);

  const loadSnapshot = useCallback(async (isInitial: boolean) => {
    if (isInitial) setLoading(true);
    try {
      const res = await fetch("/api/admin/health/full", {
        headers: getAuthHeaders(),
        cache: "no-store",
      });
      if (!res.ok && res.status !== 503) throw new Error("health unavailable");
      setSnap(await res.json());
    } catch {
      // keep last snapshot on transient error
    } finally {
      if (isInitial) setLoading(false);
    }
  }, []);

  useEffect(() => { void loadSnapshot(true); }, [loadSnapshot]);
  // 30s is enough for a health page; usePolling is visibility-aware.
  usePolling(() => loadSnapshot(false), {
    intervalMs: 30_000,
    enabled: !loading,
  });

  if (loading || !snap) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <WidgetLoading />
        <WidgetLoading />
        <WidgetLoading />
      </div>
    );
  }

  const gateways = snap.components?.gateways;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      <StatusDot
        status={snap.status}
        label="Overall"
        detail={snap.status === "healthy" ? "All systems nominal" : `Status: ${snap.status}`}
      />
      <StatusDot
        status={snap.components?.database?.status ?? "unknown"}
        label="Database"
        detail={typeof snap.components?.database?.latency === "number" ? `${snap.components.database.latency}ms` : undefined}
      />
      <StatusDot
        status={gateways?.status ?? "unknown"}
        label="Gateways"
        detail={typeof gateways?.online === "number" ? `${gateways.online} online / ${gateways?.offline ?? 0} offline` : undefined}
      />
    </div>
  );
}

export default function SystemHealthPage() {
  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <div className="surface-card p-2 bg-emerald-500/10">
          <Activity className="w-5 h-5 text-action-success" />
        </div>
        <div>
          <h1 className="text-lg font-semibold text-text-primary">System Health</h1>
          <p className="text-xs text-text-muted">
            Live infrastructure status — database, redis, gateways and services.
          </p>
        </div>
      </div>

      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Manage and monitor health for campus operations."
        why="Use this page first when any other admin surface starts returning errors or slow responses."
        contextLabel="Health"
        statusSummary="Review current health state and take action below."
        primaryAction={{ label: "Admin Overview", href: "/admin" }}
        secondaryAction={{ label: "Campus Reports", href: "/admin/reports" }}
      />

      <WidgetBoundary title="Health Snapshot">
        <HealthSnapshotBar />
      </WidgetBoundary>

      <WidgetBoundary title="Health Dashboard">
        <HealthDashboard />
      </WidgetBoundary>

      {/* Component drill-downs — every major widget opens its own detail page */}
      <WidgetBoundary title="Drill-downs">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: "Gateways", hint: "gate inventory + connectivity", href: "/admin/gates" },
            { label: "Jobs & Workers", hint: "queues, runs, dead-letter", href: "/admin/workers" },
            { label: "System Events", hint: "ops log + job activity", href: "/admin/ops" },
            { label: "Alerts", hint: "triage & lifecycle", href: "/admin/alerts" },
            { label: "Exceptions", hint: "flagged scans", href: "/admin/exceptions" },
            { label: "Audit Trail", hint: "security events", href: "/admin/audit-logs" },
          ].map((d) => (
            <Link
              key={d.label}
              href={d.href}
              className="surface-card bg-bg-surface p-3 block hover:border-action-primary/40 transition-all"
            >
              <p className="text-xs font-semibold text-text-primary">{d.label}</p>
              <p className="text-[11px] text-text-muted mt-0.5">{d.hint}</p>
            </Link>
          ))}
        </div>
      </WidgetBoundary>      <DrillDownNav links={ [
  { href: "/admin/overview", label: "Overview" },
  { href: "/admin/attendance", label: "Attendance" },
  { href: "/admin/faculty", label: "Faculty" },
  { href: "/admin/classes", label: "Classes" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
] } />

    </div>
  );
}
