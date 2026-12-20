"use client";
import { useEffect, useState } from "react";

/**
 * React 19 / Next 15+ App Router: `params` passed to a client component is a
 * `Promise<{ ... }>` (asynchronous route params). Use this hook to resolve
 * the segment values.
 */
export function useResolvedParams<T extends Record<string, string | string[]>>(
  params: Promise<T>
): T | null {
  const [resolved, setResolved] = useState<T | null>(null);
  useEffect(() => {
    let cancelled = false;
    params.then((v) => {
      if (!cancelled) setResolved(v);
    });
    return () => {
      cancelled = true;
    };
  }, [params]);
  return resolved;
}
