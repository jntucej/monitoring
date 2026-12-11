"use client";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { PresenceCommandCenter } from "@/components/presence/PresenceCommandCenter";
import { UncategorizedSidePanel } from "@/components/monitoring/UncategorizedSidePanel";
import { LiveAnomalyWatch } from "@/components/monitoring/LiveAnomalyWatch";

export default function AdminPresencePage() {
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <PageHeader title="Presence" subtitle="Live campus PRESENT/ABSENT hierarchy + uncategorized triage" />
      <PresenceCommandCenter />
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <section className="rounded-xl border border-border bg-bg-elevated p-4">
          <h2 className="mb-3 text-sm font-semibold">Live Anomaly & SLA Watch</h2>
          <LiveAnomalyWatch />
        </section>
        <UncategorizedSidePanel />
      </div>
    </div>
  );
}
