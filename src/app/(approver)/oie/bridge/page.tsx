"use client";

/**
 * /oie/bridge — OIE Protected Escalations, Circulars & Adapters.
 * 3-tab console (Protected Escalations & Grievances / Exam Circulars & Recall /
 * Adapters & Static Hall Map). Privacy: static hall-block topology only —
 * zero live GPS / geofence / biometric reader state.
 */
import { Suspense } from "react";
import { OieShell } from "@/components/oie/OieShell";
import { PageLoading } from "@/components/shared/LoadingStates";

export default function OieBridgePage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <OieShell view="bridge" />
    </Suspense>
  );
}
