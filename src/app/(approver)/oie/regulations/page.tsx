"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

/**
 * /oie/regulations — OIE Regulation Drafting, Equivalency & Rollover Staging.
 * 3-tab studio (Regulation Cloning & Fee Slabs / Subject Equivalency Maps /
 * Annual Rollover Staging). OIE is the Steward: drafts + lints + dry-runs,
 * never solo-publishes (routes to Principal quorum).
 */
import { Suspense } from "react";
import { OieShell } from "@/components/oie/OieShell";
import { PageLoading } from "@/components/shared/LoadingStates";

export default function OieRegulationsPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <OieShell view="regulations" />
    <DrillDownNav links={[
  { href: "/oie", label: "Approvals" },
  { href: "/oie/examination-day-access", label: "Exam Day Access" },
  { href: "/oie/queue/pending", label: "Pending Queue" }
]} />
</Suspense>
  );
}
