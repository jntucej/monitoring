"use client";

import { Suspense } from "react";
import { MissionControl } from "@/components/sysadmin/mission/MissionControl";
import { PageLoading } from "@/components/shared/LoadingStates";

/**
 * /sysadmin/policy-console — Governance & Quorum (Custodian View, spec §1.5).
 * Read-only inspection of academic regulations / fee slabs / facilities.config
 * (badged "Custodian View Only — Steward: OIE/Admin, Owner: Principal") plus
 * the Immutable Meta-Rule co-sign interface for governance_matrix.
 */
export default function SysadminPolicyConsolePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <MissionControl view="governance" />
    </Suspense>
  );
}
