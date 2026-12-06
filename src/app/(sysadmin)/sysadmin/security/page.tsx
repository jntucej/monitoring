"use client";

import { Suspense } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageLoading } from "@/components/shared/LoadingStates";
import { AegisSysOpsDashboard } from "@/components/sysadmin/AegisSysOpsDashboard";

export default function SysadminSecurityPage() {
  return (
    <AuthGuard allowedRoles={["sysadmin"]}>
      <Suspense fallback={<PageLoading />}>
        <AegisSysOpsDashboard />
      </Suspense>
    </AuthGuard>
  );
}
