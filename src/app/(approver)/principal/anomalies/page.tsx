"use client";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { AnomalyQueueWorkbench } from "@/components/monitoring/AnomalyQueueWorkbench";

export default function PrincipalAnomaliesPage() {
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <PageHeader title="Integrity, Quorum & Escalations" subtitle="Owner-level anomaly oversight with quorum-gated actions" />
      <AnomalyQueueWorkbench />
    </div>
  );
}
