"use client";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { AnomalyQueueWorkbench } from "@/components/monitoring/AnomalyQueueWorkbench";
import { LiveAnomalyWatch } from "@/components/monitoring/LiveAnomalyWatch";

export default function PrincipalAnomaliesPage() {
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <PageHeader title="Integrity, Quorum & Escalations" subtitle="Owner-level anomaly oversight with quorum-gated actions" />
      <section className="rounded-xl border border-border bg-bg-elevated p-4">
        <h2 className="mb-3 text-sm font-semibold">Live Watch</h2>
        <LiveAnomalyWatch />
      </section>
      <section className="rounded-xl border border-border bg-bg-elevated p-4">
        <h2 className="mb-3 text-sm font-semibold">Queue</h2>
        <AnomalyQueueWorkbench />
      </section>
    </div>
  );
}
