"use client";

// Mission view wrappers for the /sysadmin Mission Control dashboard.
// Each wrapper fetches its module's data, renders the Content + Drawer pair,
// and manages the selected-entity state. Previously these lived in standalone
// sub-pages; they are now views inside the single canonical dashboard.

import { useState } from "react";
import { useDashboardData } from "@/hooks/useDashboardData";
import { Skeleton } from "@/components/ui/skeleton";

import { AlertsContent } from "@/components/sysadmin/domains/alerts/AlertsContent";
import { RunbooksContent } from "@/components/sysadmin/domains/alerts/RunbooksContent";
import { RunbooksDrawer } from "@/components/sysadmin/domains/alerts/RunbooksDrawer";
import { SafetyContent } from "@/components/sysadmin/domains/alerts/SafetyContent";
import type {
  RunbooksData, RunbooksEntity,
  SafetyData,
} from "@/components/sysadmin/domains/alerts/types";
import type { AlertsData } from "@/components/sysadmin/domains/alerts/types";

import { FeatureFlagsContent } from "@/components/sysadmin/domains/platform/FeatureFlagsContent";
import { FeatureFlagsDrawer } from "@/components/sysadmin/domains/platform/FeatureFlagsDrawer";
import { NotificationsContent } from "@/components/sysadmin/domains/platform/NotificationsContent";
import { NotificationsDrawer } from "@/components/sysadmin/domains/platform/NotificationsDrawer";
import { WebhooksContent } from "@/components/sysadmin/domains/platform/WebhooksContent";
import { WebhooksDrawer } from "@/components/sysadmin/domains/platform/WebhooksDrawer";
import type {
  FeatureFlagsData, FeatureFlagsEntity,
  NotificationsData, NotificationsEntity,
  WebhooksData, WebhooksEntity,
} from "@/components/sysadmin/domains/platform/types";

import { JobsContent } from "@/components/sysadmin/domains/automation/JobsContent";
import { MaintenanceContent } from "@/components/sysadmin/domains/automation/MaintenanceContent";
import { MaintenanceDrawer } from "@/components/sysadmin/domains/automation/MaintenanceDrawer";
import type {
  JobsData,
  MaintenanceData, MaintenanceEntity,
} from "@/components/sysadmin/domains/automation/types";

import { PromotionsContent } from "@/components/sysadmin/domains/identity/PromotionsContent";
import type { PromotionsData } from "@/components/sysadmin/domains/identity/types";

import { HodIdInput } from "@/components/sysadmin/HodIdInput";

function Shell({ loading, error, children }: { loading: boolean; error: string | null; children: React.ReactNode }) {
  if (loading) return <Skeleton className="h-64 w-full" />;
  if (error)
    return (
      <div role="alert" className="surface-card p-4 text-sm" style={{ borderColor: "var(--action-danger)" }}>
        {error}
      </div>
    );
  return <>{children}</>;
}

export function AlertsMissionView() {
  const { data, loading, error } = useDashboardData<AlertsData>("/api/admin/alerts/overview");
  return (
    <Shell loading={loading} error={error}>
      {data && <AlertsContent data={data} />}
    </Shell>
  );
}

export function RunbooksMissionView() {
  const { data, loading, error, refresh } = useDashboardData<RunbooksData>("/api/admin/alerts/runbooks/overview");
  const [sel, setSel] = useState<RunbooksEntity | null>(null);
  return (
    <Shell loading={loading} error={error}>
      {data && <RunbooksContent data={data} onRowClick={setSel} />}
      <RunbooksDrawer entity={sel} onClose={() => setSel(null)} onMutate={refresh} />
    </Shell>
  );
}

export function SafetyMissionView() {
  const { data, loading, error } = useDashboardData<SafetyData>("/api/admin/alerts/safety/overview");
  return (
    <Shell loading={loading} error={error}>
      {data && <SafetyContent data={data} />}
    </Shell>
  );
}

export function FeatureFlagsMissionView() {
  const { data, loading, error, refresh } = useDashboardData<FeatureFlagsData>("/api/admin/platform/feature-flags/overview");
  const [sel, setSel] = useState<FeatureFlagsEntity | null>(null);
  return (
    <Shell loading={loading} error={error}>
      {data && <FeatureFlagsContent data={data} onRowClick={setSel} />}
      <FeatureFlagsDrawer entity={sel} onClose={() => setSel(null)} onMutate={refresh} />
    </Shell>
  );
}

export function NotificationsMissionView() {
  const { data, loading, error, refresh } = useDashboardData<NotificationsData>("/api/admin/platform/notifications/overview");
  const [sel, setSel] = useState<NotificationsEntity | null>(null);
  return (
    <Shell loading={loading} error={error}>
      {data && <NotificationsContent data={data} onRowClick={setSel} />}
      <NotificationsDrawer entity={sel} onClose={() => setSel(null)} onMutate={refresh} />
    </Shell>
  );
}

export function WebhooksMissionView() {
  const { data, loading, error, refresh } = useDashboardData<WebhooksData>("/api/admin/platform/webhooks/overview");
  const [sel, setSel] = useState<WebhooksEntity | null>(null);
  return (
    <Shell loading={loading} error={error}>
      {data && <WebhooksContent data={data} onRowClick={setSel} />}
      <WebhooksDrawer entity={sel} onClose={() => setSel(null)} onMutate={refresh} />
    </Shell>
  );
}

export function JobsMissionView() {
  const { data, loading, error } = useDashboardData<JobsData>("/api/admin/scheduled-jobs");
  return (
    <Shell loading={loading} error={error}>
      {data && <JobsContent data={data} />}
    </Shell>
  );
}

export function MaintenanceMissionView() {
  const { data, loading, error, refresh } = useDashboardData<MaintenanceData>("/api/admin/maintenance");
  const [sel, setSel] = useState<MaintenanceEntity | null>(null);
  return (
    <Shell loading={loading} error={error}>
      {data && <MaintenanceContent data={data} onRowClick={setSel} />}
      <MaintenanceDrawer entity={sel} onClose={() => setSel(null)} onMutate={refresh} />
    </Shell>
  );
}

export function PromotionsMissionView() {
  const { data, loading, error } = useDashboardData<PromotionsData>("/api/admin/promotions/overview");
  return (
    <Shell loading={loading} error={error}>
      {data && <PromotionsContent data={data} loading={loading} error={error} />}
    </Shell>
  );
}

export function DepartmentsMissionView() {
  const [hod, setHod] = useState("");
  const [resolved, setResolved] = useState<string | null>(null);
  return (
    <div className="space-y-3">
      <p className="text-sm text-text-muted">Search &amp; resolve HOD (Head of Department) by roll/ID.</p>
      <HodIdInput value={hod} onChange={setHod} onResolved={(id) => setResolved(id)} />
      {resolved && <p className="text-xs text-action-success">Resolved HOD: {resolved}</p>}
    </div>
  );
}

export function StaffMissionView() {
  // Staff onboarding — enrollment codes are issued via the Manage workbench.
  const { data, loading, error } = useDashboardData<Record<string, unknown>>("/api/admin/users/enrollment-codes");
  return (
    <Shell loading={loading} error={error}>
      <div className="space-y-3">
        <p className="text-sm text-text-muted">
          Staff enrollment codes. Issue / revoke codes from the Manage workbench
          (People &amp; Roles module) — codes are scoped per role with expiry.
        </p>
        {data && <pre className="surface-card overflow-auto p-3 text-xs">{JSON.stringify(data, null, 2)}</pre>}
      </div>
    </Shell>
  );
}
