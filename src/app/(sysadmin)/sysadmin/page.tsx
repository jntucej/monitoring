"use client";

import { Suspense } from "react";
import { SysadminControlPlane } from "@/components/sysadmin/controlplane/SysadminControlPlane";

/**
 * /sysadmin — SysAdmin Control Plane (sectioned, fully data-driven).
 *
 * The main sysadmin dashboard renders the sectioned control plane:
 * Overview / Outbox / LLM Circuit / Topology / DLQ / Adapters /
 * Regulations / Runtime — all live from /api/config/catalog +
 * /api/sysadmin/state. Zero hardcoded values.
 *
 * (Previously this rendered the legacy wall-of-panels MissionControl.
 * That old UI is gone; the control plane is now the home dashboard.)
 */
export default function SysadminPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center text-sm text-text-secondary">
          Loading sysadmin control plane…
        </div>
      }
    >
      <SysadminControlPlane />
    </Suspense>
  );
}
