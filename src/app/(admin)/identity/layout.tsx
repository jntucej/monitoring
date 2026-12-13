"use client";

import { Suspense, useEffect } from "react";
import { IdentityShell } from "@/components/identity/IdentityShell";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageLoading } from "@/components/shared/LoadingStates";
import { bindIdentityEvents } from "@/stores/identityStore";
import type { Role } from "@/lib/types";

/**
 * Identity segment layout.
 *
 * The IAM console manages institutional accounts, so it is gated to admin and
 * sysadmin exactly like the other administrator surfaces. AuthGuard is the
 * client-side gate; server-side authorization of the identity API is tracked in
 * docs/identity/security.md and is not yet implemented.
 */
export default function IdentityLayout({ children }: { children: React.ReactNode }) {
  // Bind the event bus so any domain event updates the reactive cache.
  useEffect(() => bindIdentityEvents(), []);

  return (
    <AuthGuard allowedRoles={["admin", "sysadmin"] as Role[]}>
      <Suspense fallback={<PageLoading />}>
        <IdentityShell>{children}</IdentityShell>
      </Suspense>
    </AuthGuard>
  );
}
