"use client";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { AnomalyQueueWorkbench } from "@/components/monitoring/AnomalyQueueWorkbench";

export default function HodAnomaliesPage() {
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <PageHeader title="Department Anomalies" subtitle="Department-scoped bunking, proxy, and attendance disputes" />
      <AnomalyQueueWorkbench />
    </div>
  );
}
