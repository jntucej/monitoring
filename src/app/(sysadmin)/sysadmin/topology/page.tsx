"use client";
import { PageHeader } from "@/components/admin/shared/PageHeader";

export default function SysadminTopologyPage() {
  return (
    <div className="p-4 sm:p-6 space-y-4">
      <PageHeader title="Topology" subtitle="Campus topology, RBAC, and meta-rule quorum" />
      <p className="text-sm text-text-muted">
        Visualize the campus node graph, active RBAC policies, and meta-rule
        quorum state. Static wayfinding by default; live telemetry requires
        StepUpModal + is_noted_audit.
      </p>
    </div>
  );
}
