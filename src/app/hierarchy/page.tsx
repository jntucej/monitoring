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

function HierarchyInner() {
  const sp = useSearchParams();
  const rawArea = (sp.get("area") ?? "institutional") as AreaId;
  const defaultArea: AreaId = VALID_AREAS.includes(rawArea) ? rawArea : "institutional";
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

export default function HierarchyPage() {
  return (
    <AuthGuard>
      <Suspense fallback={<PageLoading />}>
        <HierarchyInner />
      </Suspense>
    </AuthGuard>
  );
}
