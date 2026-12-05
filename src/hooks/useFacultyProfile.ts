"use client";

/**
 * useFacultyProfile — the data hook for the self-facing faculty profile page.
 *
 * Backed by GET /api/faculty/profile (a single BFF call returning identity +
 * teaching load + assignment history + achievements). Null-tolerant: returns
 * `null` while loading / on error so the page renders an explicit "no data"
 * state rather than crashing. The endpoint is self-scoped server-side (a
 * faculty only reads their own profile), so the hook passes no userId.
 */

import { useApiResource } from "@/hooks/useApiResource";
import type { FacultyProfile } from "@/app/api/faculty/profile/route";

export type { FacultyProfile };

export function useFacultyProfile(enabled = true) {
  const { data, loading, error, refresh } = useApiResource<{
    success: boolean;
    data: FacultyProfile;
  }>("/api/faculty/profile", { ttlMs: 30_000, enabled });

  return {
    profile: data?.data ?? null,
    loading,
    error: error ?? null,
    refresh,
  };
}
