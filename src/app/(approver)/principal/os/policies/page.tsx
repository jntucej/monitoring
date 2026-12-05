"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

/**
 * /principal/policies — Policy Studio & Annual Rollover.
 * Three-tab studio: Versioned Policies & Regulation Cloning · 1-Click Annual
 * Rollover Wizard · Governance Matrix (Meta-Rule Locked). Catalog-driven,
 * zero-hardcoded.
 */
import { Suspense } from "react";
import { PrincipalOsShell } from "@/components/principal/PrincipalOsShell";
import { PageLoading } from "@/components/shared/LoadingStates";

export default function PrincipalPoliciesPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PrincipalOsShell view="policies" />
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
