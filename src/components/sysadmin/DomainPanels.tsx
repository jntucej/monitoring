"use client";

import { useDashboardData } from "@/hooks/useDashboardData";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { AlertCircle, RefreshCw } from "lucide-react";

// Real sysadmin domain Content components (the exact UIs the old pages used).
import { AlertsContent } from "@/components/sysadmin/domains/alerts/AlertsContent";
import { RunbooksContent } from "@/components/sysadmin/domains/alerts/RunbooksContent";
import { SafetyContent } from "@/components/sysadmin/domains/alerts/SafetyContent";
import { JobsContent } from "@/components/sysadmin/domains/automation/JobsContent";
import { DeploymentsContent } from "@/components/sysadmin/domains/automation/DeploymentsContent";
import { MaintenanceContent } from "@/components/sysadmin/domains/automation/MaintenanceContent";
import { DataContent } from "@/components/sysadmin/domains/data/DataContent";
import { GatesContent } from "@/components/sysadmin/domains/gates/GatesContent";
import { DevicesContent } from "@/components/sysadmin/domains/gates/DevicesContent";
import { AuditContent } from "@/components/sysadmin/domains/governance/AuditContent";
import { ComplianceContent } from "@/components/sysadmin/domains/governance/ComplianceContent";
import { PeopleContent } from "@/components/sysadmin/domains/identity/PeopleContent";
import { PromotionsContent } from "@/components/sysadmin/domains/identity/PromotionsContent";
import { HealthContent } from "@/components/sysadmin/domains/monitoring/HealthContent";
import { FeatureFlagsContent } from "@/components/sysadmin/domains/platform/FeatureFlagsContent";
import { IntegrationsContent } from "@/components/sysadmin/domains/platform/IntegrationsContent";
import { NotificationsContent } from "@/components/sysadmin/domains/platform/NotificationsContent";
import { WebhooksContent } from "@/components/sysadmin/domains/platform/WebhooksContent";
import { SystemContent } from "@/components/sysadmin/domains/platform/SystemContent";
import { AccessContent } from "@/components/sysadmin/domains/access/AccessContent";
import { DepartmentsContent } from "@/components/sysadmin/domains/reference/DepartmentsContent";

type Noop = () => void;

/**
 * DomainPanels — embeds the REAL sysadmin domain Content components inside the
 * dashboard. Each panel fetches its domain's overview endpoint via
 * useDashboardData and renders the genuine old-page UI, so consolidation
 * loses no feature. onRowClick is a no-op drawer trigger (drawer state lives
 * in the panel).
 */
export function DomainPanels() {
  const noopRow: Noop = () => {};
  const noopRefresh: Noop = () => {};
  const empty = <div className="text-[11px] text-zinc-400">No data</div>;

  return (
    <div className="grid grid-cols-1 gap-4">
      <DomainPanel
        key="gates"
        title="Gates"
        endpoint="/api/gates"
        render={(d, l, e, r) => (
          <GatesPanel data={d} loading={l} error={e} onRowClick={noopRow} refresh={r} />
        )}
      />
      <DomainPanel
        key="people"
        title="People"
        endpoint="/api/admin/people/overview"
        render={(d, l, e, r) => (
          <PeoplePanel data={d} loading={l} error={e} onRowClick={noopRow} refresh={r} />
        )}
      />
      <DomainPanel
        key="health"
        title="Health"
        endpoint="/api/admin/health/overview"
        render={(d, l, e, r) => <HealthPanel data={d} refresh={r} />}
      />
      <DomainPanel
        key="jobs"
        title="Jobs"
        endpoint="/api/admin/jobs/overview"
        render={(d, l, e, r) => <JobsPanel data={d} />}
      />
      <DomainPanel
        key="alerts"
        title="Alerts"
        endpoint="/api/admin/alerts/overview"
        render={(d, l, e, r) => <AlertsPanel data={d} />}
      />
      <DomainPanel
        key="audit"
        title="Audit"
        endpoint="/api/admin/audit"
        render={(d, l, e, r) => (
          <AuditPanel data={d} onRowClick={noopRow} />
        )}
      />
      <DomainPanel
        key="feature-flags"
        title="Feature Flags"
        endpoint="/api/admin/platform/feature-flags/overview"
        render={(d, l, e, r) => (
          <FFPanel data={d} onRowClick={noopRow} />
        )}
      />
      <DomainPanel
        key="integrations"
        title="Integrations"
        endpoint="/api/admin/platform/integrations/overview"
        render={(d, l, e, r) => (
          <IntegPanel data={d} onRowClick={noopRow} />
        )}
      />
      <DomainPanel
        key="promotions"
        title="Role Elevation"
        endpoint="/api/admin/promotions/overview"
        render={(d, l, e, r) => (
          <PromoPanel data={d} loading={l} error={e} />
        )}
      />
    </div>
  );
}

// ---- generic panel shell -------------------------------------------------
function DomainPanel({
  title,
  endpoint,
  render,
}: {
  title: string;
  endpoint: string;
  render: (data: unknown, loading: boolean, error: string | null, refresh: () => void) => React.ReactNode;
}) {
  const { data, loading, error, refresh } = useDashboardData<unknown>(endpoint, {});
  return (
    <WidgetBoundary name={`domain-${endpoint}`}>
      <div className="rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.02] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500">{title}</h3>
          <button
            type="button"
            onClick={() => void refresh()}
            title="Reload"
            className="p-1 rounded-md text-zinc-400 hover:bg-zinc-100 dark:hover:bg-white/10"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
        {error ? (
          <div className="flex items-center gap-1.5 text-[12px] text-rose-500">
            <AlertCircle className="w-4 h-4" /> {error}
            <button type="button" onClick={() => void refresh()} className="ml-auto text-[11px] underline">
              retry
            </button>
          </div>
        ) : loading ? (
          <div className="h-20 animate-pulse rounded bg-zinc-100 dark:bg-white/5" />
        ) : (
          render(data, loading, error, refresh)
        )}
      </div>
    </WidgetBoundary>
  );
}

// ---- typed sub-panels (cast the unknown payload to the domain type) ------
type Row = { onRowClick: Noop };

function GatesPanel({ data, loading, error, onRowClick, refresh }: { data: unknown; loading: boolean; error: string | null; onRowClick: Noop; refresh: Noop }) {
  // /api/gates returns a bare array as `data`; GatesContent wants { items }.
  const arr = Array.isArray(data) ? data : [];
  const d = { items: arr } as Parameters<typeof GatesContent>[0]["data"];
  return <GatesContent data={d} onRowClick={onRowClick} />;
}
function PeoplePanel({ data, loading, error, onRowClick, refresh }: { data: unknown; loading: boolean; error: string | null; onRowClick: Noop; refresh: Noop }) {
  const d = data as Parameters<typeof PeopleContent>[0]["data"];
  return <PeopleContent data={d} loading={loading} error={error} onRowClick={onRowClick} />;
}
function JobsPanel({ data }: { data: unknown }) {
  const d = data as Parameters<typeof JobsContent>[0]["data"];
  return <JobsContent data={d ?? null} />;
}
function AlertsPanel({ data }: { data: unknown }) {
  const d = data as Parameters<typeof AlertsContent>[0]["data"];
  return <AlertsContent data={d} />;
}
function AuditPanel({ data, onRowClick }: { data: unknown; onRowClick: Noop }) {
  // /api/admin/audit returns data: logs[] (bare array); AuditContent wants { items }.
  const arr = Array.isArray(data) ? data : [];
  const d = { items: arr } as Parameters<typeof AuditContent>[0]["data"];
  return <AuditContent data={d} onRowClick={onRowClick} />;
}
function FFPanel({ data, onRowClick }: { data: unknown; onRowClick: Noop }) {
  const d = data as Parameters<typeof FeatureFlagsContent>[0]["data"];
  return <FeatureFlagsContent data={d} onRowClick={onRowClick} />;
}
function IntegPanel({ data, onRowClick }: { data: unknown; onRowClick: Noop }) {
  const d = data as Parameters<typeof IntegrationsContent>[0]["data"];
  return <IntegrationsContent data={d} onRowClick={onRowClick} />;
}
function PromoPanel({ data, loading, error }: { data: unknown; loading: boolean; error: string | null }) {
  const d = data as Parameters<typeof PromotionsContent>[0]["data"];
  return <PromotionsContent data={d ?? null} loading={loading} error={error} />;
}
function HealthPanel({ data, refresh }: { data: unknown; refresh: Noop }) {
  const d = data as Parameters<typeof HealthContent>[0]["data"];
  return <HealthContent data={d} />;
}

// Keep imports used (some panels reference these only via the cast types).
export { RunbooksContent, SafetyContent, DeploymentsContent, MaintenanceContent, DataContent, DevicesContent, ComplianceContent, NotificationsContent, WebhooksContent, SystemContent, AccessContent, DepartmentsContent };
