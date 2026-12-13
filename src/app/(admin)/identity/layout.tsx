"use client";

import { Suspense, useEffect } from "react";
import { IdentityShell } from "@/components/identity/IdentityShell";
import { IdentityRouteGuard } from "@/components/identity/IdentityRouteGuard";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageLoading } from "@/components/shared/LoadingStates";
import { bindIdentityEvents } from "@/stores/identityStore";
import type { Role } from "@/lib/types";

/**
 * Identity segment layout.
 *
 * Two layers, both client-side:
 *   1. AuthGuard — only roles that use this segment (admin, sysadmin) get in.
 *   2. IdentityRouteGuard — within that, a screen needs its IAM capability.
 *
 * Neither is the security boundary. Every identity API route enforces the same
 * capability server-side through `withIamAuth` (`src/lib/identity/authz.ts`), so
 * skipping the UI does not grant access. See docs/identity/security.md.
 */
export default function IdentityLayout({ children }: { children: React.ReactNode }) {
  // Bind the event bus so any domain event updates the reactive cache.
  useEffect(() => bindIdentityEvents(), []);

  return (
    <AuthGuard allowedRoles={["admin", "sysadmin"] as Role[]}>
      <Suspense fallback={<PageLoading />}>
        <IdentityShell>
          <IdentityRouteGuard>{children}</IdentityRouteGuard>
        </IdentityShell>
      </Suspense>
    </AuthGuard>
  );
}
