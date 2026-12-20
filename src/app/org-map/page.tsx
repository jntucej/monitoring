"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageLoading } from "@/components/shared/LoadingStates";
import { SpatialPeopleMapWorkspace } from "@/components/dashboard/SpatialPeopleMap";
import type { AreaId } from "@/lib/org-map-adapters";

const VALID_AREAS: AreaId[] = [
  "institutional",
  "department",
  "security",
  "hostel",
  "exam",
];

function OrgMapInner() {
  const sp = useSearchParams();
  // The roster "Spatial View" deep-link carries ?area + ?focusNodeId + ?search
  // so the spatial engine FLASH-pulses the focused person/team on arrival and
  // re-applies the host page's active filters.
  const rawArea = (sp.get("area") ?? null) as AreaId | null;
  const defaultArea: AreaId | undefined =
    rawArea && VALID_AREAS.includes(rawArea) ? rawArea : undefined;
  const focusNodeId = sp.get("focusNodeId") ?? undefined;
  const initialSearch = sp.get("search") ?? sp.get("focus") ?? undefined;

  return (
    <SpatialPeopleMapWorkspace
      defaultArea={defaultArea}
      initialFocusNodeId={focusNodeId}
      initialSearch={initialSearch}
    />
  );
}

export default function OrgMapPage() {
  return (
    <AuthGuard>
      <Suspense fallback={<PageLoading />}>
        <OrgMapInner />
      </Suspense>
    </AuthGuard>
  );
}
