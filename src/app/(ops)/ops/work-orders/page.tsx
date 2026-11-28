"use client";

/**
 * /ops/work-orders — Ledger, Tickets & Static Map. Per-role 2-tab work view.
 * Catalog-filtered, zero-hardcoded, live-DB.
 */
import { Suspense, useState, useCallback } from "react";
import { OpsShell } from "@/components/ops/OpsShell";
import { PageLoading } from "@/components/shared/LoadingStates";
import { OpsHarnessPill, OpsHarnessDrawer } from "@/components/ops/OpsHarnessDrawer";

export default function OpsWorkOrdersPage() {
  const [harnessOpen, setHarnessOpen] = useState(false);
  const refresh = useCallback(() => window.location.reload(), []);
  return (
    <Suspense fallback={<PageLoading />}>
      <OpsShell view="work" />
      <OpsHarnessPill onClick={() => setHarnessOpen(true)} />
      <OpsHarnessDrawer open={harnessOpen} onClose={() => setHarnessOpen(false)} onMutated={refresh} />
    </Suspense>
  );
}
