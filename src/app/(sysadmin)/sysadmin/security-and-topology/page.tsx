"use client";

import { Suspense } from "react";
import { MissionControl } from "@/components/sysadmin/mission/MissionControl";
import { PageLoading } from "@/components/shared/LoadingStates";

export default function SysadminSecurityTopologyPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <MissionControl view="topology" />
    </Suspense>
  );
}
