// src/components/cejos/studio/hooks/useStudioContext.ts
// ─────────────────────────────────────────────────────────────────────────────
// Workstream B — frontend hook for the Studio Context Engine.
//
// Calls POST /api/sysadmin/studio-context (sysadmin+admin, read-only) and
// returns the grounded answer + evidence + context metadata. Uses the shared
// studioClient so envelope handling / errors stay consistent with Phase 1.
//
// The caller passes the active workspace + selected entity; this hook never
// supplies a role — the server enforces authorization.
// ─────────────────────────────────────────────────────────────────────────────
"use client";

import { useCallback, useState } from "react";
import { studioFetch, StudioError } from "@/lib/studio/studioClient";

export interface ContextSourceInfo {
  source: string;
  provenance: string;
  status: string;
  freshness: "live" | "stale" | "unknown";
  missing: boolean;
  count: number | null;
}

export interface ContextResult {
  mode: "llm" | "deterministic";
  model: string | null;
  answer: string;
  citations: string[];
  note?: string;
  context: {
    workspace: string;
    role: string;
    selectedEntity: string | null;
    sources: ContextSourceInfo[];
    unavailable: string[];
    assembledAt: string;
  };
  evidence?: Array<Record<string, unknown>>;
}

export interface UseStudioContextResult {
  status: "idle" | "loading" | "ready" | "error";
  result: ContextResult | null;
  error: StudioError | null;
  ask: (args: {
    workspace: string;
    question: string;
    selectedEntity?: string | null;
    filters?: Record<string, unknown>;
    signal?: AbortSignal;
  }) => Promise<ContextResult | null>;
}

export function useStudioContext(): UseStudioContextResult {
  const [status, setStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [result, setResult] = useState<ContextResult | null>(null);
  const [error, setError] = useState<StudioError | null>(null);

  const ask = useCallback(
    async (args: {
      workspace: string;
      question: string;
      selectedEntity?: string | null;
      filters?: Record<string, unknown>;
      signal?: AbortSignal;
    }): Promise<ContextResult | null> => {
      setStatus("loading");
      setError(null);
      try {
        const data = await studioFetch<ContextResult>("/api/sysadmin/studio-context", {
          method: "POST",
          body: {
            workspace: args.workspace,
            question: args.question,
            selectedEntity: args.selectedEntity ?? null,
            filters: args.filters,
          },
          signal: args.signal,
        });
        if (args.signal?.aborted) return null;
        setResult(data);
        setStatus("ready");
        return data;
      } catch (err) {
        if (args.signal?.aborted) return null;
        const studioErr =
          err instanceof StudioError
            ? err
            : new StudioError("CONTEXT_ERROR", err instanceof Error ? err.message : "Context error", 0);
        setError(studioErr);
        setStatus("error");
        return null;
      }
    },
    []
  );

  return { status, result, error, ask };
}
