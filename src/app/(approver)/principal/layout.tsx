"use client";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";

import { AuthGuard } from "@/components/shared/AuthGuard";
import { PrincipalDesktopShell } from "./_shell/PrincipalDesktopShell";

/**
 * Principal layout.
 *
 * The Principal shell intentionally has NO global EntityInspector drawer:
 * every record opens as a dedicated detail page (audit, decisions, cases,
 * delegations, escalations, emergency, etc.) so the user never has to
 * manage a side panel. Drawer-free by design.
 */
export default function PrincipalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGuard allowedRoles={["principal", "admin", "sysadmin"]}>
      <Suspense fallback={<PageLoading />}>
        <PrincipalDesktopShell>{children}</PrincipalDesktopShell>
      </Suspense>
    </AuthGuard>
  );
}
