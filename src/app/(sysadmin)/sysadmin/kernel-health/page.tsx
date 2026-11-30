"use client";

import { Suspense } from "react";
import { MissionControl } from "@/components/sysadmin/mission/MissionControl";
import { PageLoading } from "@/components/shared/LoadingStates";

export default function SysadminKernelHealthPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <MissionControl view="infra" />
    </Suspense>
  );
}
