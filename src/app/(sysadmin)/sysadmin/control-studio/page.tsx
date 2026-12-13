"use client";

import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import { ControlStudio } from "@/components/sysadmin/control-studio/ControlStudio";

/**
 * /sysadmin/control-studio — the Autonomous Campus Control Studio.
 *
 * Six views over the closed-loop kernel: 3D Architecture, Neural Mesh,
 * Agent Mesh, Policy & CI/CD, Task Timeline, and the Wave Orchestrator.
 * Every view hydrates from a real reader API — no mock arrays, no silent
 * failure-swallowing. Gated to sysadmin + admin (the Custodian + Owner tiers).
 */
export default function ControlStudioPage() {
  return (
    <AuthGuard allowedRoles={["sysadmin", "admin"]}>
      <PageHeader
        title="Autonomous Campus Control Studio"
        subtitle="Live closed-loop oversight of the AUTOPILOT orchestrator, agent mesh, policy gates, and model-gateway telemetry."
      />
      <ControlStudio />
    </AuthGuard>
  );
}
