"use client";

/**
 * /family/passes — Pass History & Static Wayfinding (PARENT/GUARDIAN) or
 * Visit Log & Gate Timestamps (VISITOR). Catalog-filtered, zero-hardcoded,
 * live-DB.
 */
import { Suspense, useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { FamilyShell } from "@/components/family/FamilyShell";
import { PageLoading } from "@/components/shared/LoadingStates";
import { FamilyHarnessPill, FamilyHarnessDrawer } from "@/components/family/FamilyHarnessDrawer";

export default function FamilyPassesPage() {
  const { role } = useAuth();
  const [harnessOpen, setHarnessOpen] = useState(false);
  useEffect(() => {
    (window as any).__FAM_ROLE = role === "guardian" ? "GUARDIAN" : role === "visitor" ? "VISITOR" : "PARENT";
  }, [role]);
  return (
    <Suspense fallback={<PageLoading />}>
      <FamilyShell view="passes" />
      <FamilyHarnessPill onClick={() => setHarnessOpen(true)} />
      <FamilyHarnessDrawer open={harnessOpen} onClose={() => setHarnessOpen(false)} onMutated={() => window.location.reload()} />
    </Suspense>
  );
}
