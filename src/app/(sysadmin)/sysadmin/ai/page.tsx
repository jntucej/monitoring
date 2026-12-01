"use client";

import { Suspense } from "react";
import { SysadminControlPlane } from "@/components/sysadmin/controlplane/SysadminControlPlane";

/**
 * /sysadmin/ai — SysAdmin AI & Control Plane.
 *
 * Sectioned control plane: Overview / Outbox / LLM Circuit / Topology / DLQ /
 * Adapters / Regulations / Runtime. All data live from /api/config/catalog +
 * /api/sysadmin/state. Zero hardcoded values.
 */
export default function SysadminAIPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center text-sm text-text-secondary">
          Loading AI control plane…
        </div>
      }
    >
      <SysadminControlPlane />
    </Suspense>
  );
}
