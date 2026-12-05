"use client";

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
    </Suspense>
  );
}
