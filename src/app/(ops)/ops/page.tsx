"use client";

/**
 * /ops — Live Ops Shift & Headcount. MESS_INCHARGE / CARETAKER / SUPERVISOR
 * each see their role-specific KPI strip + live tabs. WORKER sees the
 * mobile-first task-card stack. Catalog-filtered, zero-hardcoded, live-DB.
 */
import { Suspense } from "react";
import { OpsShell } from "@/components/ops/OpsShell";
import { PageLoading } from "@/components/shared/LoadingStates";

export default function OpsPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <OpsShell view="ops" />
    </Suspense>
  );
}
