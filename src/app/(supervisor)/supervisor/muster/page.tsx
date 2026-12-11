"use client";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { EmergencyMusterCommand } from "@/components/monitoring/EmergencyMusterCommand";

export default function SupervisorMusterPage() {
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <PageHeader title="Field Muster Check-Off" subtitle="Mobile-first 1-tap SAFE / NEEDS_ASSISTANCE at assembly points" />
      <EmergencyMusterCommand />
    </div>
  );
}
