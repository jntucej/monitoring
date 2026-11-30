"use client";

import { PageHeader } from "@/components/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { Skeleton } from "@/components/ui/skeleton";
import { useDashboardData } from "@/hooks/useDashboardData";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { CommandCenterContent } from "@/components/sysadmin/domains/overview/CommandCenterContent";
import type { CommandCenterData } from "@/components/sysadmin/domains/overview/types";
import { TaskContinuity } from "@/components/retention/TaskContinuity";
import { UnifiedCampusCalendar } from "@/components/retention/UnifiedCampusCalendar";
import { QuickActions } from "@/components/shared/QuickActions";
import { NotificationCenter } from "@/components/shared/NotificationCenter";
import { SysadminHealthPanel } from "@/components/approver/SysadminHealthPanel";
import { AdminAlertsPanel } from "@/components/approver/AdminAlertsPanel";
import { DevMessagesPanel } from "@/components/admin/DevMessagesPanel";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { LivePulseStrip } from "@/components/shared/LivePulseStrip";
import { ObservabilityStackPanel } from "@/components/sysadmin/monitoring/ObservabilityStackPanel";
import { BentoPresetCanvas } from "@/components/sysadmin/BentoPresetCanvas";
import { SysadminHarnessPill, SysadminHarnessDrawer } from "@/components/sysadmin/SysadminHarnessDrawer";
import { useState, Suspense } from "react";

/**
 * /sysadmin — Mission Control.
 *
 * Spec §1.1: Customizable Bento Canvas with Workspace Presets
 * (Normal Ops / Exam Day War Room / Incident Triage) persisted per user
 * in the DB (sysadmin_workspace_presets). Below the bento canvas the
 * legacy Command Center content is retained for backward compatibility
 * with existing bookmarks.
 */
export default function SysadminCommandCenterPage() {
  const { data, loading, error, refresh } = useDashboardData<CommandCenterData>(
    "/api/admin/overview",
    { ttlMs: 20_000, pollMs: 10_000 }
  );
  const [harnessOpen, setHarnessOpen] = useState(false);

  return (
    <>
      {/* Spec §4.4 — SysAdmin Harness Drawer (dev/staging gate) */}
      <div className="fixed bottom-4 right-4 z-40">
        <SysadminHarnessPill onOpen={() => setHarnessOpen(true)} />
      </div>
      <SysadminHarnessDrawer open={harnessOpen} onClose={() => setHarnessOpen(false)} />

      {/* Spec §1.1 — Mission Control Bento Canvas */}
      <PageHeader
        title="Mission Control"
        subtitle="Customizable workspace — presets persisted per user"
        onRefresh={refresh}
        refreshing={loading && data != null}
      />

      <WidgetBoundary name="BentoPresetCanvas" title="Workspace Presets">
        <BentoPresetCanvas />
      </WidgetBoundary>

      {/* Legacy Command Center content (preserved for bookmarks) */}
      {loading && data == null ? (
        <CommandCenterSkeleton />
      ) : error ? (
        <div
          role="alert"
          className="surface-card bg-action-danger/5 p-5 text-sm text-text-primary"
        >
          <p className="flex items-center gap-2 font-medium text-action-danger">
            <AlertTriangle className="h-4 w-4" />
            Failed to load command center
          </p>
          <p className="mt-1 text-xs text-text-muted">{error}</p>
          <button
            type="button"
            onClick={refresh}
            className="surface-card mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 min-h-11 text-xs hover:bg-bg-elevated"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      ) : (
        data && (
          <WidgetBoundary name="CommandCenter" title="Command Center">
            <CommandCenterContent data={data} onRefresh={refresh} />
          </WidgetBoundary>
        )
      )}
      <WidgetBoundary name="TaskContinuity" title="Task Continuity">
        <TaskContinuity />
      </WidgetBoundary>
      <WidgetBoundary name="UnifiedCampusCalendar" title="Unified Campus Calendar">
        <UnifiedCampusCalendar />
      </WidgetBoundary>

      <WidgetBoundary name="SysadminHealthPanel" title="Service Health">
        <SysadminHealthPanel />
      </WidgetBoundary>
      <WidgetBoundary name="AdminAlertsPanel" title="Alerts">
        <AdminAlertsPanel />
      </WidgetBoundary>
      <WidgetBoundary name="DevMessagesPanel" title="Dev Messages">
        <DevMessagesPanel />
      </WidgetBoundary>
      <WidgetBoundary name="QuickActions" title="Quick Actions">
        <QuickActions />
      </WidgetBoundary>
      <WidgetBoundary name="NotificationCenter" title="Notification Center">
        <NotificationCenter />
      </WidgetBoundary>
      <WidgetBoundary name="ObservabilityStackPanel" title="Observability Stack & Live Logs">
        <ObservabilityStackPanel />
      </WidgetBoundary>

    </>
  );
}

function CommandCenterSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true" inert>
      <ContextSituationBar
        roleLabel="System Admin"
        purpose="Live operational state"
        why="Treat this as the first page to check when anything on campus stops working as expected."
        contextLabel="Live operational state"
        statusSummary="Review current live operational state state and take action below."
        primaryAction={{ label: "SysAdmin Overview", href: "/sysadmin" }}
        secondaryAction={{ label: "System Health", href: "/sysadmin/health" }}
      />
      <LivePulseStrip items={[{ id: "stack", label: "System Health", valueLabel: "Live", tone: "ok", benchmark: "Containers, DB, Redis & backups" }, { id: "maker", label: "Two-Person", valueLabel: "Active", tone: "warn", benchmark: "Review pending academic status & actions" }]} />
      <Skeleton className="h-20 w-full rounded-2xl" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
        <Skeleton className="h-28 rounded-2xl" />
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Skeleton className="h-56 rounded-2xl lg:col-span-2" />
        <Skeleton className="h-56 rounded-2xl" />
      </div>
    </div>
  );
}
