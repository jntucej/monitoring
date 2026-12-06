"use client";

import { Suspense } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageLoading } from "@/components/shared/LoadingStates";
import { SentinelSysAdminDashboard } from "@/components/sysadmin/SentinelSysAdminDashboard";

export default function SysadminCommandCenterPage() {
  return (
    <AuthGuard allowedRoles={["sysadmin"]}>
      <Suspense fallback={<PageLoading />}>
        <SentinelSysAdminDashboard />
      </Suspense>
    </AuthGuard>
  );
}
