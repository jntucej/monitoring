// src/hooks/useFacultyGatekeeper.ts
//
// The Stage-1 Gatekeeper data layer: one fetch for the live state
// (register locks, CIE grid, knowledge gaps, private vault, mentees,
// outbox) + the catalog facultyGatekeeper policy slice (nav, thresholds,
// form registry). Both are null-tolerant — an empty scope degrades to
// "no data", never a crash, never a fabricated value.

"use client";

import { useApiResource } from "@/hooks/useApiResource";
import { useCatalog } from "@/hooks/useCatalog";
import type { FacultyGatekeeperState, FacultyGKCatalog } from "@/lib/faculty-gatekeeper-types";

export interface UseFacultyGatekeeper {
  state: FacultyGatekeeperState | null;
  catalog: FacultyGKCatalog | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

export function useFacultyGatekeeper(enabled = true): UseFacultyGatekeeper {
  const { data: stateRes, loading, error, refresh } = useApiResource<{
    success: boolean;
    data: FacultyGatekeeperState;
    error?: string;
  }>("/api/faculty/state/gatekeeper", { ttlMs: 30_000, enabled });

  const { catalog: fullCatalog } = useCatalog(enabled);
  const catalog: FacultyGKCatalog | null = (fullCatalog?.facultyGatekeeper as FacultyGKCatalog | undefined) ?? null;

  return {
    state: stateRes?.data ?? null,
    catalog,
    loading,
    error: error ?? stateRes?.error ?? null,
    refresh,
  };
}
