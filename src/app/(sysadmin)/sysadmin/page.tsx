"use client";

import { Suspense } from "react";
import SysadminMissionControl from "@/components/sysadmin/SysadminMissionControl";

/**
 * /sysadmin — SysAdmin Mission Control (HeroUI v3).
 *
 * Standalone data-driven dashboard: DLQ, LLM circuit, fleet latency,
 * quorum, gates & R2 retention. Zero hardcoded values — all data from
 * /api/sysadmin/state + /api/config/catalog.
 */
export default function SysadminPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center text-sm text-text-secondary">
          Loading sysadmin mission control…
        </div>
      }
    >
      <SysadminMissionControl />
    </Suspense>
  );
}
