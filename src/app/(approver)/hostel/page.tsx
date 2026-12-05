"use client";

/**
 * /hostel — Gate Passes, Curfew Watches & Biometric Feed.
 * KPI strip + 3-tab operations (5-step pass queue / curfew watches /
 * H0201 biometric feed). Catalog-driven, zero-hardcoded, live-DB.
 */
import { Suspense } from "react";
import { HostelShell } from "@/components/hostel/HostelShell";
import { PageLoading } from "@/components/shared/LoadingStates";

export default function HostelGatePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <HostelShell view="gate" />
    </Suspense>
  );
}
