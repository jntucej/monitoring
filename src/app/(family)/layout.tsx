"use client";

import { Suspense } from "react";
import { PageLoading } from "@/components/shared/LoadingStates";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { GlobalEntityInspector } from "@/components/shared/GlobalEntityInspector";
import { RoleResponsiveShell } from "@/components/shell/RoleResponsiveShell";
import { FAMILY_NAV, NAV_STORAGE_KEY } from "./_shell/nav";
import { ROLES } from "@/lib/roles";
import type { Role } from "@/lib/types";

const MANIFEST = {
  role: "family",
  brand: { short: "Family & Guest", long: "Parent · Guardian · Visitor" },
  rootHref: "/family",
  hasProfile: false,
  storageKey: NAV_STORAGE_KEY,
  nav: FAMILY_NAV,
};

const FAMILY_ROLES = [ROLES.PARENT, ROLES.GUARDIAN, ROLES.VISITOR] as Role[];

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <AuthGuard allowedRoles={FAMILY_ROLES}>
      <Suspense fallback={<PageLoading />}>
        <RoleResponsiveShell manifest={MANIFEST}>{children}</RoleResponsiveShell>
        <GlobalEntityInspector />
      </Suspense>
    </AuthGuard>
  );
}
