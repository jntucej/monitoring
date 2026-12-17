"use client";

import { Suspense } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageLoading } from "@/components/shared/LoadingStates";
import { SentinelSysAdminDashboard } from "@/components/sysadmin/SentinelSysAdminDashboard";
import { EcosystemHealthCard } from "@/components/sysadmin/EcosystemHealthCard";

export default function SysadminCommandCenterPage() {
  return (
    <AuthGuard allowedRoles={["sysadmin"]}>
      <Suspense fallback={<PageLoading />}>
        <div className="space-y-6">
          <EcosystemHealthCard />
          <SentinelSysAdminDashboard />
        </div>
      </Suspense>
    </AuthGuard>
  );
}
