"use client";

/**
 * /hostel/bridge-and-telemetry — Hostel Bridge, Circulars & Gate Telemetry.
 * 3-tab console (Bridge & Anti-Ragging / Circulars & Recall / Gate &
 * Perimeter Telemetry). Privacy: static topology + 30m-cutoff counter only.
 */
import { Suspense } from "react";
import { HostelShell } from "@/components/hostel/HostelShell";
import { PageLoading } from "@/components/shared/LoadingStates";

export default function HostelBridgePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <HostelShell view="bridge" />
    </Suspense>
  );
}
