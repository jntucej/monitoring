"use client";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { EmergencyMusterCommand } from "@/components/monitoring/EmergencyMusterCommand";

export default function AdminMusterPage() {
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <PageHeader title="Muster & Lockdown" subtitle="Emergency muster control — activate, track, all-clear" />
      <EmergencyMusterCommand />
    </div>
  );
}
