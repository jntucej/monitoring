"use client";

/**
 * useIdentityApi — fetch helper for /api/v1/identity endpoints.
 * Returns { data, loading, error, reload } and a mutation helper with
 * optimistic-rollback support.
 */

import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";

export interface IdentityApiResponse<T> {
  success: boolean;
  data?: T;
  error?: { code: string; message: string; details?: unknown };
}

export function useIdentityApi<T>(path: string, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(path, { headers: getAuthHeaders(), cache: "no-store" });
      const body = (await res.json().catch(() => null)) as IdentityApiResponse<T> | null;
      if (!res.ok || !body?.success) {
        setError(body?.error?.message ?? `request failed (${res.status})`);
        setData(null);
      } else {
        setData(body.data ?? (null as T));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "network error");
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, ...deps]);

  useEffect(() => {
    void load();
  }, [load]);

  return { data, loading, error, reload: load };
}

/**
 * Mutate with optimistic update + rollback.
 * Callers pass the current value, an optimistic next value, and the API call.
 */
export function useIdentityMutate() {
  return useCallback(
    async <T,>(
      optimistic: (prev: T | null) => T,
      api: () => Promise<T>,
      prevValue: T | null,
      commit?: (value: T) => void
    ) => {
      const next = optimistic(prevValue);
      commit?.(next);
      try {
        const result = await api();
        commit?.(result);
        return result;
      } catch {
        commit?.(prevValue as T); // rollback
        throw new Error("mutation failed — rolled back");
      }
    },
    []
  );
}
