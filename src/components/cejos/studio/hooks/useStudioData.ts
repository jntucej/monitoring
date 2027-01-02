// src/components/cejos/studio/hooks/useStudioData.ts
// ─────────────────────────────────────────────────────────────────────────────
// Generic data hook that pairs with the studioClient (src/lib/studio/studioClient.ts).
//
// Responsibilities:
//   · Create an AbortController per mount + per `deps` change.
//   · Abort the in-flight request on unmount (prevents setState-after-unmount).
//   · Expose { data, status, error, reload }.
//   · `reload()` re-runs the fetch with a fresh controller.
//
// No global cache. Each hook instance is scoped to its component.
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { StudioError } from "@/lib/studio/studioClient";

export type StudioStatus = "idle" | "loading" | "ready" | "error";

export interface StudioData<T> {
  data: T | undefined;
  status: StudioStatus;
  error: StudioError | null;
  /** Re-run the fetch. The previous in-flight request is aborted. */
  reload: () => void;
  /**
   * Wall-clock time (ms epoch) the current `data` was successfully fetched, or
   * null when no successful fetch has landed yet. Drives the Reliability
   * Center's freshness column — a stale-but-present value is shown as stale,
   * never as "healthy".
   */
  lastFetchedAt: number | null;
}

type Fetcher<T> = (signal: AbortSignal) => Promise<T>;

export function useStudioData<T>(
  fetcher: Fetcher<T>,
  deps: ReadonlyArray<unknown>
): StudioData<T> {
  const [data, setData] = useState<T | undefined>(undefined);
  const [status, setStatus] = useState<StudioStatus>("loading");
  const [error, setError] = useState<StudioError | null>(null);
  const [lastFetchedAt, setLastFetchedAt] = useState<number | null>(null);
  const controllerRef = useRef<AbortController | null>(null);

  // Keep the latest fetcher in a ref (updated in the effect below, not during
  // render) so the abort + refetch cycle stays stable without re-firing on
  // every render when the caller inlines the fetcher.
  const fetcherRef = useRef(fetcher);

  const run = useCallback((trigger: "initial" | "reload") => {
    // Abort any in-flight request from a previous run before starting a new one.
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setStatus("loading");
    setError(null);
    if (trigger === "initial") setData(undefined);

    fetcherRef
      .current(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setData(result);
        setStatus("ready");
        setLastFetchedAt(Date.now());
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const studioError =
          err instanceof StudioError
            ? err
            : new StudioError(
                "UNKNOWN",
                err instanceof Error ? err.message : "Unknown error",
                0
              );
        setError(studioError);
        setStatus("error");
      });
  }, []);

  useEffect(() => {
    fetcherRef.current = fetcher;
    // Defer so setState happens outside the synchronous effect body; aborting
    // on cleanup prevents a stale response from rewriting unmounted state.
    const handle = window.setTimeout(() => run("initial"), 0);
    return () => {
      window.clearTimeout(handle);
      controllerRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  const reload = useCallback(() => {
    run("reload");
  }, [run]);

  return { data, status, error, reload, lastFetchedAt };
}

// Re-export for workspace import convenience.
export { StudioError } from "@/lib/studio/studioClient";
