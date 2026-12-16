"use client";

import { Suspense } from "react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/operator/shared/PageHeader";
import { OperatorPageLoading } from "@/components/operator/shared/OperatorLoading";
import { OPERATOR_PAGE_CLASS } from "@/components/operator/shared/OperatorUI";
import { OperatorNotifications } from "@/components/operator/shared/OperatorNotifications";

function OperatorNotificationsInner() {
  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <PageHeader
        title="Notifications"
        subtitle="Alerts, approvals, and system messages relevant to your role"
        breadcrumb={[{ label: "Operator", href: "/operator" }]}
      />

      <ContextSituationBar
        roleLabel="Gate Operator"
        purpose="Real-time alert dispatch center for high-priority gate incidents, pass alerts, and system pings"
        contextLabel="Operator Notifications"
        statusSummary="Monitor real-time security alerts, curfew breach warnings, and hardware telemetry pings."
        why="Pings notify you when students trigger invalid pass warnings, when guard coverage shifts, or when supervisors issue alerts."
        primaryAction={{ label: "Gate Desk", href: "/operator" }}
        secondaryAction={{ label: "Exceptions Register", href: "/operator/exceptions" }}
      />

      <OperatorNotifications compact={false} pollMs={30_000} />

      <DrillDownNav links={[{ href: "/operator", label: "Home" }]} />
    </div>
  );
}

export default function OperatorNotificationsPage() {
  return (
    <Suspense fallback={<OperatorPageLoading />}>
      <OperatorNotificationsInner />
    </Suspense>
  );
}
