"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense } from "react";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";

import { AnalyticsTab } from "@/components/mess/MessOperations";
import { MessExclusionTrend } from "@/components/mess/MessExclusionTrend";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

export default function AdminMessAnalyticsPage() {
  return (
    <div className="space-y-5">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Historical meal-day counts — declared vs confirmed vs no-show"
        why="Export these reports for the mess committee and vendor settlement reviews."
        contextLabel="Historical meal-day counts — declared vs confirmed vs no-show"
        statusSummary="Review current historical meal-day counts — declared vs confirmed vs no-show state and take action below."
        primaryAction={{ label: "Admin Overview", href: "/admin" }}
        secondaryAction={{ label: "Campus Reports", href: "/admin/reports" }}
      />
      <PageHeader title="Mess — Analytics" subtitle="Historical meal-day counts — declared vs confirmed vs no-show" />
      <Suspense fallback={<PageLoading />}>
        <WidgetBoundary title="Mess Analytics">
          <AnalyticsTab />
        </WidgetBoundary>
        <MessExclusionTrend />
      </Suspense>
      <DrillDownNav links={ [
  { href: "/admin/overview", label: "Overview" },
  { href: "/admin/attendance", label: "Attendance" },
  { href: "/admin/faculty", label: "Faculty" },
  { href: "/admin/classes", label: "Classes" },
  { href: "/admin/audit-logs", label: "Audit Logs" },
] } />

    </div>
  );
}
