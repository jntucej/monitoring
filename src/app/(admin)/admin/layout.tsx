"use client";

import React from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageLoading } from "@/components/shared/LoadingStates";
import type { Role } from "@/lib/types";

/**
 * Admin Control Plane Layout — standalone full-screen institutional shell.
 */
export default function AdminConsoleLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGuard allowedRoles={["admin", "sysadmin"] as Role[]}>
      <React.Suspense fallback={<PageLoading />}>
        <div className="h-dvh overflow-y-auto bg-bg-base [-webkit-overflow-scrolling:touch]">
          {children}
        </div>
      </React.Suspense>
    </AuthGuard>
  );
}
