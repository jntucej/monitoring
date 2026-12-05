"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

/**
 * /hostel/mess-and-config — Mess Rebates, Billing & facilities.config Studio.
 * 3-tab studio (Mess Rebate Queue / Billing Ledger / facilities.config
 * Steward Studio). Chief Warden drafts; VP/Principal activates.
 */
import { Suspense } from "react";
import { HostelShell } from "@/components/hostel/HostelShell";
import { PageLoading } from "@/components/shared/LoadingStates";

export default function HostelMessConfigPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <HostelShell view="mess" />
    <DrillDownNav links={[
  { href: "/hostel", label: "Approvals" },
  { href: "/hostel/mess-and-config", label: "Mess & Config" },
  { href: "/hostel/bridge-and-telemetry", label: "Bridge & Telemetry" }
]} />
</Suspense>
  );
}
