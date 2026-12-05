"use client";

/**
 * useUrlState — URL as state.
 *
 * A single filter/tab/search value stored in the query string so a deep link
 * or a refresh reproduces the exact view, and so the browser Back/Forward
 * buttons step through filter changes.
 *
 * Uses `router.replace` (not push) for filter changes: a filter tweak should
 * not spam history, while drill-down navigation (Link) still pushes. The
 * component that calls this must sit inside a <Suspense> boundary, per the
 * Next.js app-router contract for useSearchParams.
 */

import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

export function useUrlState(key: string, defaultValue = "") {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const value = params.get(key) ?? defaultValue;

  const setValue = useCallback(
    (next: string) => {
      const sp = new URLSearchParams(params.toString());
      if (!next || next === defaultValue) sp.delete(key);
      else sp.set(key, next);
      const qs = sp.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [key, defaultValue, params, pathname, router],
  );

  return [value, setValue] as const;
}