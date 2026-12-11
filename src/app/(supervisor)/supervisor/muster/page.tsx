"use client";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { EmergencyMusterCommand } from "@/components/monitoring/EmergencyMusterCommand";
import { LiveMusterGauge } from "@/components/monitoring/LiveMusterGauge";

export default function SupervisorMusterPage() {
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <PageHeader title="Field Muster Check-Off" subtitle="Mobile-first 1-tap SAFE / NEEDS_ASSISTANCE at assembly points" />
      <section className="rounded-xl border border-border bg-bg-elevated p-4">
        <h2 className="mb-3 text-sm font-semibold">Command</h2>
        <EmergencyMusterCommand />
      </section>
      <section className="rounded-xl border border-border bg-bg-elevated p-4">
        <h2 className="mb-3 text-sm font-semibold">Live Accounted / Total Present</h2>
        <LiveMusterGauge />
      </section>
    </div>
  );
}
