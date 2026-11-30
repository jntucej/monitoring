"use client";

import { Suspense } from "react";
import { MissionControl } from "@/components/sysadmin/mission/MissionControl";
import { PageLoading } from "@/components/shared/LoadingStates";

/**
 * /sysadmin — Mission Control (Spec §1.1).
 * The full 5-workbench HeroUI canvas: bento presets, kernel & infra ops,
 * campus topology, governance & quorum, automation & forms. All data
 * derives from /api/sysadmin/state + /api/config/catalog (zero hardcoded).
 */
export default function SysadminMissionControlPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <MissionControl view="mission" />
    </Suspense>
  );
}
