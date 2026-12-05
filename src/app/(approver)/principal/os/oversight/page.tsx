"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

/**
 * /principal/oversight — Audited Telemetry, Emergency & 8-Year Archival.
 * Three-tab console: Audited Campus Map & Emergency Control · 8-Year Retention
 * & NAAC/NBA Ledger · Immutable Audit Trail. Catalog-driven, zero-hardcoded.
 */
import { Suspense } from "react";
import { PrincipalOsShell } from "@/components/principal/PrincipalOsShell";
import { PageLoading } from "@/components/shared/LoadingStates";

export default function PrincipalOversightPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PrincipalOsShell view="oversight" />
    <DrillDownNav links={[
  { href: "/principal", label: "Approvals" },
  { href: "/principal/home", label: "Today" },
  { href: "/principal/approvals", label: "Pending" },
  { href: "/principal/people", label: "People" },
  { href: "/principal/operations", label: "Operations" }
]} />
</Suspense>
  );
}
