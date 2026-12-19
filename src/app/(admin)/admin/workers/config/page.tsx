"use client";

import Link from "next/link";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { WorkerTypeAndBlockPanel } from "@/components/admin/WorkerTypeAndBlockPanel";
import { ArrowLeft } from "lucide-react";

/**
 * Worker infrastructure config — worker types, blocks, and assignment rules.
 * Split off from /admin/workers (shift tracker) so the ops dashboard stays
 * focused on live shift state while type/block management is a separate
 * configuration surface.
 */
export default function AdminWorkerConfigPage() {
  return (
    <div className="min-h-dvh bg-[var(--bg)]">
      <div className="p-4 sm:p-6 space-y-4 sm:space-y-6">
        <div className="flex items-center gap-2">
          <Link
            href="/admin/workers"
            className="inline-flex items-center gap-1 text-xs font-medium text-text-muted hover:text-text-primary"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Worker shifts
          </Link>
        </div>

        <ContextSituationBar
          roleLabel="Campus Admin"
          purpose="Worker type, block, and duty-assignment configuration"
          why="Changes here drive the worker shift tracker and contractor compliance rules."
          contextLabel="Worker infrastructure config"
          statusSummary="Review worker type and block configuration."
          primaryAction={{ label: "Worker Shifts", href: "/admin/workers" }}
          secondaryAction={{ label: "Admin Overview", href: "/admin" }}
        />

        <PageHeader
          title="Worker Infrastructure Config"
          subtitle="Worker types, blocks, and duty-assignment rules"
        />

        <WidgetBoundary title="Worker Types & Blocks">
          <WorkerTypeAndBlockPanel />
        </WidgetBoundary>

        <DrillDownNav
          links={[
            { href: "/admin/workers", label: "Worker Shifts" },
            { href: "/admin/staff", label: "Staff" },
            { href: "/admin/overview", label: "Overview" },
          ]}
        />
      </div>
    </div>
  );
}
