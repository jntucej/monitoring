"use client";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { GlobalEntityInspector } from "@/components/shared/GlobalEntityInspector";
import { RoleResponsiveShell } from "@/components/shell/RoleResponsiveShell";
import { OPS_NAV, NAV_STORAGE_KEY } from "./_shell/nav";
import { ROLES } from "@/lib/roles";
import type { Role } from "@/lib/types";

const MANIFEST = {
  role: "ops",
  brand: { short: "Ops & Estate", long: "Mess · Caretaker · Supervisor · Worker" },
  rootHref: "/ops",
  hasProfile: false,
  storageKey: NAV_STORAGE_KEY,
  nav: OPS_NAV,
};

const OPS_ROLES = [
  ROLES.MESS_INCHARGE,
  ROLES.CARETAKER,
  ROLES.SUPERVISOR,
  ROLES.WORKER,
] as Role[];

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard allowedRoles={OPS_ROLES}>
      <Suspense fallback={<PageLoading />}>
        <RoleResponsiveShell manifest={MANIFEST}>{children}</RoleResponsiveShell>
        <GlobalEntityInspector />
      </Suspense>
    </AuthGuard>
  );
}
