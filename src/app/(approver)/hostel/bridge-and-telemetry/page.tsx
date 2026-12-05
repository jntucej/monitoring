"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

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
    <DrillDownNav links={[
  { href: "/hostel", label: "Approvals" },
  { href: "/hostel/mess-and-config", label: "Mess & Config" },
  { href: "/hostel/bridge-and-telemetry", label: "Bridge & Telemetry" }
]} />
</Suspense>
  );
}
