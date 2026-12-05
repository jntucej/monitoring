"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

/**
 * /principal — Executive Command & Unified Sign-Offs.
 * The Principal (Data Owner / CAC Chair) command surface: KPI strip + the
 * three-tab unified sign-off queue. Catalog-driven, zero-hardcoded.
 */
import { Suspense } from "react";
import { PrincipalOsShell } from "@/components/principal/PrincipalOsShell";
import { PageLoading } from "@/components/shared/LoadingStates";

export default function PrincipalCommandPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <PrincipalOsShell view="command" />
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
