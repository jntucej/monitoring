"use client";

import { Suspense } from "react";
import { SysadminControlPlane } from "@/components/sysadmin/controlplane/SysadminControlPlane";

/**
 * /sysadmin/ai — sectioned AI & Control Plane (secondary view).
 *
 * The main /sysadmin dashboard renders the Mission Control (SysadminMissionPage).
 * This page hosts the sectioned control plane as an alternate view.
 */
export default function SysadminAIPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center text-sm text-text-secondary">
          Loading control plane…
        </div>
      }
    >
      <SysadminControlPlane />
    </Suspense>
  );
}
