"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense } from "react";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";

import { SmsComposer } from "@/components/admin/sms/SmsComposer";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";

export default function AdminSmsComposePage() {
  return (
    <div className="space-y-5">
      <ContextSituationBar
        roleLabel="Campus Admin"
        purpose="Compose and queue bulk SMS to campus segments or individual recipients."
        why="Messages broadcast from here are charged to the institutional SMS gateway and logged per recipient."
        contextLabel="Compose and queue bulk SMS to campus segments or individual recipients."
        statusSummary="Review current compose and queue bulk sms to campus segments or individual recipients. state and take action below."
        primaryAction={{ label: "Admin Overview", href: "/admin" }}
        secondaryAction={{ label: "Campus Reports", href: "/admin/reports" }}
      />
      <PageHeader
        title="Send SMS"
        subtitle="Compose and queue bulk SMS to campus segments or individual recipients."
      />
      <Suspense fallback={<PageLoading />}>
        <WidgetBoundary title="SMS Composer">
          <SmsComposer />
        </WidgetBoundary>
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
