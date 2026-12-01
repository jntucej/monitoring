"use client";

import { Suspense } from "react";
import { SysadminMissionPage } from "@/components/sysadmin/SysadminMissionPage";

/**
 * /sysadmin — SysAdmin Mission Control (the most-connected, fully data-driven UI).
 *
 * Renders MissionControl, which pulls from 12 live endpoints:
 * /api/sysadmin/state, /api/config/catalog, /api/sysadmin/loki-logs,
 * /api/sysadmin/outbox/replay, /api/sysadmin/quorum/cosign,
 * /api/sysadmin/policy-console/dry-run-verify, /api/sysadmin/workspace-presets,
 * /api/sysadmin/infrastructure, /api/sysadmin/form-schemas,
 * /api/sysadmin/adapters/upsert-or-test, /api/sysadmin/runtime/update,
 * /api/sysadmin/harness. Zero hardcoded values.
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
      <SysadminMissionPage />
    </Suspense>
  );
}
