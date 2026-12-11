"use client";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { EmergencyMusterCommand } from "@/components/monitoring/EmergencyMusterCommand";

export default function PrincipalMusterPage() {
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <PageHeader title="Muster, Telemetry & Lockdown" subtitle="Audited emergency muster with live telemetry (Noted)" />
      <EmergencyMusterCommand />
    </div>
  );
}
