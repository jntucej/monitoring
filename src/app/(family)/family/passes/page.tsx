"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

/**
 * /family/passes — Pass History & Static Wayfinding (PARENT/GUARDIAN) or
 * Visit Log & Gate Timestamps (VISITOR). Catalog-filtered, zero-hardcoded,
 * live-DB.
 */
import { Suspense, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { FamilyShell } from "@/components/family/FamilyShell";
import { PageLoading } from "@/components/shared/LoadingStates";

export default function FamilyPassesPage() {
  const { role } = useAuth();
  useEffect(() => {
    (window as any).__FAM_ROLE = role === "guardian" ? "GUARDIAN" : role === "visitor" ? "VISITOR" : "PARENT";
  }, [role]);
  return (
    <Suspense fallback={<PageLoading />}>
      <FamilyShell view="passes" />
    <DrillDownNav links={[
  { href: "/family", label: "Pulse" },
  { href: "/family/passes", label: "Passes" }
]} />
</Suspense>
  );
}
