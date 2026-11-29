"use client";

/**
 * /hod/os — the full HOD OS dashboard (Stage-2 Authority Bridge & BoS/IQAC
 * Governance Kernel). Exact visual parity with the JJR23 reference prototype.
 * All institutional rules come from /api/config/catalog (hodOsPolicy) +
 * /api/hod/os/state (live DB). Zero hardcoded thresholds in this page.
 */
import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { HodOsShellV2 } from "@/components/hod/HodOsShellV2";

export default function HodOsPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <HodOsShellV2 />
    </Suspense>
  );
}
