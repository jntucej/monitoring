"use client";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { AnomalyQueueWorkbench } from "@/components/monitoring/AnomalyQueueWorkbench";

export default function AdminAnomaliesPage() {
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <PageHeader title="Anomalies" subtitle="Open anomaly queue — reconcile, forward, or dismiss" />
      <AnomalyQueueWorkbench />
    </div>
  );
}
