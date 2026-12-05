"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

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
    <DrillDownNav links={[
  { href: "/hod/home", label: "Home" },
  { href: "/hod/approvals", label: "Approvals" },
  { href: "/hod/faculty/directory", label: "Faculty" },
  { href: "/hod/students", label: "Students" },
  { href: "/hod/classes", label: "Classes" }
]} />
</Suspense>
  );
}
