"use client";

import { Suspense } from "react";
import { SysadminControlPlane } from "@/components/sysadmin/controlplane/SysadminControlPlane";

/**
 * /sysadmin — SysAdmin Kernel Control Plane.
 *
 * All data is live from /api/config/catalog + /api/sysadmin/state.
 * Zero hardcoded values.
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
