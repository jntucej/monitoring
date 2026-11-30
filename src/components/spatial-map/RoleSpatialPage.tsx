"use client";

/**
 * RoleSpatialPage — the shared renderer for every /<role>/spatial-map page.
 * It resolves the *current session's* role (falling back to the prop when the
 * session has no role yet), maps that role to its default spatial area, and
 * renders the single reusable <SpatialPeopleMapWorkspace/> engine so the map
 * auto-scopes to that role's area (institutional / department / security /
 * hostel / exam).
 *
 * This is the "front the role" deliverable: one engine, many thin role pages.
 */
import { Suspense } from "react";
import { useAuth } from "@/hooks/useAuth";
import { AuthGuard } from "@/components/shared/AuthGuard";
import { PageLoading } from "@/components/shared/LoadingStates";
import { SpatialPeopleMapWorkspace } from "@/components/dashboard/SpatialPeopleMap";
import { defaultAreaForRole } from "@/lib/spatial-map-role-mapping";
import type { AreaId } from "@/lib/org-map-adapters";

export function RoleSpatialPage({ area, roleLabel }: { area: AreaId; roleLabel?: string }) {
  const { user } = useAuth();
  const resolvedArea = user?.role ? defaultAreaForRole(user.role) : area;

  return (
    <AuthGuard>
      <Suspense fallback={<PageLoading />}>
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="text-sm">
            <span className="font-semibold">
              {roleLabel ? `${roleLabel} · ` : "Your "}
              Spatial People Map
            </span>
            <span className="ml-2 text-[11px] text-neutral-500 dark:text-zinc-400">
              scoped to area: {resolvedArea}
            </span>
          </div>
        </div>
        <SpatialPeopleMapWorkspace defaultArea={resolvedArea} />
      </Suspense>
    </AuthGuard>
  );
}
