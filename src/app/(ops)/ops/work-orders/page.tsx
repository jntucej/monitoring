"use client";

/**
 * /ops/work-orders — Ledger, Tickets & Static Map. Per-role 2-tab work view.
 * Catalog-filtered, zero-hardcoded, live-DB.
 */
import { Suspense } from "react";
import { OpsShell } from "@/components/ops/OpsShell";
import { PageLoading } from "@/components/shared/LoadingStates";

export default function OpsWorkOrdersPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <OpsShell view="work" />
    </Suspense>
  );
}
