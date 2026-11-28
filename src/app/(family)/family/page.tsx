"use client";

/**
 * /family — Ward Pulse & Step-2 Consent. PARENT / GUARDIAN see ward academic
 * + dues pulse, pending consents, alerts. VISITOR sees the guest-pass QR +
 * public guidelines. Catalog-filtered, zero-hardcoded, live-DB.
 */
import { Suspense, useState, useEffect } from "react";
import { useAuth } from "@/hooks/useAuth";
import { FamilyShell } from "@/components/family/FamilyShell";
import { PageLoading } from "@/components/shared/LoadingStates";
import { FamilyHarnessPill, FamilyHarnessDrawer } from "@/components/family/FamilyHarnessDrawer";

export default function FamilyPage() {
  const { role } = useAuth();
  const [harnessOpen, setHarnessOpen] = useState(false);
  useEffect(() => {
    (window as any).__FAM_ROLE = role === "guardian" ? "GUARDIAN" : role === "visitor" ? "VISITOR" : "PARENT";
  }, [role]);
  return (
    <Suspense fallback={<PageLoading />}>
      <FamilyShell view="pulse" />
      <FamilyHarnessPill onClick={() => setHarnessOpen(true)} />
      <FamilyHarnessDrawer open={harnessOpen} onClose={() => setHarnessOpen(false)} onMutated={() => window.location.reload()} />
    </Suspense>
  );
}
