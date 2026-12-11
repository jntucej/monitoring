"use client";
import { PageHeader } from "@/components/admin/shared/PageHeader";

export default function SupervisorShiftsPage() {
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <PageHeader title="Guard Shifts, Posts & Patrols" subtitle="Post coverage, handovers, and patrol telemetry" />
      <p className="text-sm text-text-muted">
        Shift wall and post coverage live behind /supervisor/shift. This route
        is a lean entry into the composite shift workbench.
      </p>
    </div>
  );
}
