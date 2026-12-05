"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

/**
 * /family — Ward Pulse & Step-2 Consent. PARENT / GUARDIAN see ward academic
 * + dues pulse, pending consents, alerts. VISITOR sees the guest-pass QR +
 * public guidelines. Catalog-filtered, zero-hardcoded, live-DB.
 */
import { Suspense, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { FamilyShell } from "@/components/family/FamilyShell";
import { PageLoading } from "@/components/shared/LoadingStates";

export default function FamilyPage() {
  const { role } = useAuth();
  useEffect(() => {
    (window as any).__FAM_ROLE = role === "guardian" ? "GUARDIAN" : role === "visitor" ? "VISITOR" : "PARENT";
  }, [role]);
  return (
    <Suspense fallback={<PageLoading />}>
      <FamilyShell view="pulse" />
    <DrillDownNav links={[
  { href: "/family", label: "Pulse" },
  { href: "/family/passes", label: "Passes" }
]} />
</Suspense>
  );
}
