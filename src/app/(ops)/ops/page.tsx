"use client";

/**
 * /ops — Live Ops Shift & Headcount. MESS_INCHARGE / CARETAKER / SUPERVISOR
 * each see their role-specific KPI strip + live tabs. WORKER sees the
 * mobile-first task-card stack. Catalog-filtered, zero-hardcoded, live-DB.
 */
import { Suspense, useState, useCallback } from "react";
import { OpsShell } from "@/components/ops/OpsShell";
import { PageLoading } from "@/components/shared/LoadingStates";
import { OpsHarnessPill, OpsHarnessDrawer } from "@/components/ops/OpsHarnessDrawer";

export default function OpsPage() {
  const [harnessOpen, setHarnessOpen] = useState(false);
  const refresh = useCallback(() => window.location.reload(), []);
  return (
    <Suspense fallback={<PageLoading />}>
      <OpsShell view="ops" />
      <OpsHarnessPill onClick={() => setHarnessOpen(true)} />
      <OpsHarnessDrawer open={harnessOpen} onClose={() => setHarnessOpen(false)} onMutated={refresh} />
    </Suspense>
  );
}
