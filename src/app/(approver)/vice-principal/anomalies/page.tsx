"use client";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { AnomalyQueueWorkbench } from "@/components/monitoring/AnomalyQueueWorkbench";

export default function VicePrincipalAnomaliesPage() {
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <PageHeader title="Escalated Anomalies" subtitle="Hostel + security escalation rollup for the vice principal" />
      <AnomalyQueueWorkbench />
    </div>
  );
}
