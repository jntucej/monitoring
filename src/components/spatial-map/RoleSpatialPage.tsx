"use client";

/**
 * RoleSpatialPage — the shared renderer for every /<role>/spatial-map page.
 * The live `/api/org-map` backend resolves the role's authorized default area
 * from the session, so the frontend never hardcodes role → area mappings.
 */
import { Suspense } from "react";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageLoading } from "@/components/shared/LoadingStates";
import { SpatialPeopleMapWorkspace } from "@/components/dashboard/SpatialPeopleMap";

export function RoleSpatialPage({ roleLabel }: { roleLabel?: string }) {
  return (
    <AuthGuard>
      <Suspense fallback={<PageLoading />}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="text-sm">
            <span className="font-semibold">
              {roleLabel ? `${roleLabel} · ` : "Your "}
              Spatial People Map
            </span>
            <span className="ml-2 text-[11px] text-text-muted">
              Scope resolved from your live session
            </span>
          </div>
        </div>
        <SpatialPeopleMapWorkspace />
      </Suspense>
    </AuthGuard>
  );
}
