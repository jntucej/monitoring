"use client";

// src/components/sysadmin/OrphanPanels.tsx
// Compact the 8 legacy standalone panels that were built but never wired into
// the consolidated dashboard. Each embeds directly (no new pages). All back
// their work to REAL API endpoints. Rendered in the "More Modules" workbench
// below the ModulesOverview grid.

import { useState } from "react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { AlumniPanel } from "@/components/sysadmin/AlumniPanel";
import { ComplianceSettings } from "@/components/sysadmin/ComplianceSettings";
import { IntegrationsDashboard } from "@/components/sysadmin/IntegrationsDashboard";
import { LMSIntegration } from "@/components/sysadmin/LMSIntegration";
import { ScheduledJobsPanel } from "@/components/sysadmin/ScheduledJobsPanel";
import { SecurityManagement } from "@/components/sysadmin/SecurityManagement";
import { SysadminMonthlyReviewPanel } from "@/components/sysadmin/SysadminMonthlyReviewPanel";
import { UserRolesPanel } from "@/components/sysadmin/UserRolesPanel";
import { AgentCommandCenter } from "@/components/sysadmin/agent-command-center/AgentCommandCenter";
import { SystemHealthPanel } from "@/components/sysadmin/monitoring/SystemHealthPanel";
import { GrafanaEmbed } from "@/components/sysadmin/monitoring/GrafanaEmbed";

const PANELS = [
  { id: "alumni", title: "Alumni Lifecycle", sub: "Graduate / deprovision / auto-enroll students" },
  { id: "security", title: "Security Management", sub: "IP allowlist + security stats" },
  { id: "compliance", title: "Compliance Settings", sub: "Anonymize / export / retention" },
  { id: "integrations", title: "Integrations", sub: "LDAP sync + platform integrations" },
  { id: "lms", title: "LMS Integration", sub: "LMS status + sync" },
  { id: "scheduled-jobs", title: "Scheduled Jobs", sub: "Cron / scheduled job control" },
  { id: "review", title: "Monthly Review", sub: "Sysadmin monthly ops review" },
  { id: "agent", title: "Agent Command Center", sub: "Overview / approvals / infra workers / traces" },
  { id: "system-health", title: "System Health", sub: "Live system + service health" },
  { id: "grafana", title: "Grafana", sub: "Embedded metrics dashboard" },
] as const;

type PanelId = (typeof PANELS)[number]["id"];

export function OrphanPanels() {
  const [active, setActive] = useState<PanelId | "user-roles">("alumni");

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-sm font-bold tracking-tight">Full Panels</h2>
        <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
          Standalone sysadmin panels, compacted into modules — no separate pages.
        </p>
      </div>

      {/* tab strip */}
      <div className="flex flex-wrap gap-1.5">
        {PANELS.map((p) => (
          <button
            key={p.id}
            onClick={() => setActive(p.id)}
            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
              active === p.id
                ? "bg-white dark:bg-white/10 border-zinc-300 dark:border-white/20 text-zinc-900 dark:text-white"
                : "bg-transparent border-zinc-200 dark:border-white/10 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-white/5"
            }`}
          >
            {p.title}
          </button>
        ))}
        <button
          onClick={() => setActive("user-roles")}
          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
            active === "user-roles"
              ? "bg-white dark:bg-white/10 border-zinc-300 dark:border-white/20 text-zinc-900 dark:text-white"
              : "bg-transparent border-zinc-200 dark:border-white/10 text-zinc-500 dark:text-zinc-400 hover:bg-zinc-50 dark:hover:bg-white/5"
          }`}
        >
          User Roles
        </button>
      </div>

      {/* active panel */}
      <div className="rounded-2xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-zinc-900 p-4">
        {active === "alumni" && (
          <WidgetBoundary name="orphan-alumni">
            <AlumniPanel tab="auto" />
          </WidgetBoundary>
        )}
        {active === "security" && (
          <WidgetBoundary name="orphan-security">
            <SecurityManagement />
          </WidgetBoundary>
        )}
        {active === "compliance" && (
          <WidgetBoundary name="orphan-compliance">
            <ComplianceSettings />
          </WidgetBoundary>
        )}
        {active === "integrations" && (
          <WidgetBoundary name="orphan-integrations">
            <IntegrationsDashboard />
          </WidgetBoundary>
        )}
        {active === "lms" && (
          <WidgetBoundary name="orphan-lms">
            <LMSIntegration />
          </WidgetBoundary>
        )}
        {active === "scheduled-jobs" && (
          <WidgetBoundary name="orphan-scheduled-jobs">
            <ScheduledJobsPanel />
          </WidgetBoundary>
        )}
        {active === "review" && (
          <WidgetBoundary name="orphan-review">
            <SysadminMonthlyReviewPanel />
          </WidgetBoundary>
        )}
        {active === "agent" && (
          <WidgetBoundary name="orphan-agent">
            <AgentCommandCenter />
          </WidgetBoundary>
        )}
        {active === "system-health" && (
          <WidgetBoundary name="orphan-system-health">
            <SystemHealthPanel />
          </WidgetBoundary>
        )}
        {active === "grafana" && (
          <WidgetBoundary name="orphan-grafana">
            <GrafanaEmbed />
          </WidgetBoundary>
        )}
        {active === "user-roles" && (
          <WidgetBoundary name="orphan-user-roles">
            <div className="text-xs text-zinc-500 mb-3">
              Pick a user from the People workbench to manage their roles. This panel is a
              sub-widget of a specific user.
            </div>
            <div className="rounded-lg border border-dashed border-zinc-300 dark:border-white/15 p-6 text-center text-xs text-zinc-400">
              UserRolesPanel requires a userId — open it from the People inspector.
            </div>
          </WidgetBoundary>
        )}
      </div>
    </div>
  );
}
