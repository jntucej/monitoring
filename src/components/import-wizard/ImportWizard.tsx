"use client";

/**
 * ImportWizard — the orchestrator for the reusable import experience.
 *
 * Drives the shared, system-agnostic stage components (./shared/*) against the
 * lifecycle adapter selected in the Context stage (./adapters). It is a thin
 * controller over the pure seven-stage state machine (./importWizardState):
 *
 *   - The adapter owns the backend contract (System A payload vs Systems B/C
 *     batchCode). This component never assembles a request body itself.
 *   - The state machine owns the stage transitions and the data-integrity
 *     gates (results only after a successful commit, confirm requires a
 *     completed validation, a new source fully resets state).
 *   - CSV/payload/batchCode live ONLY in React state. Nothing is written to
 *     localStorage (data-integrity gate), and the commit endpoint is never
 *     probed for status.
 *   - The frontend never calls invalidateCatalogCache() — the server commit
 *     service owns cache invalidation.
 *
 * No domain validation happens here; every verdict comes from the server.
 */

import { useCallback, useReducer } from "react";
import { CheckCircle2 } from "lucide-react";
import { useOptionalToast } from "@/components/ui/toast";
import {
  INITIAL_WIZARD_STATE,
  wizardReducer,
} from "./importWizardState";
import { buildAdapter } from "./adapters";
import { createJsonClient } from "./adapters/http";
import { getAuthHeaders } from "@/lib/utils";
import type { ImportSource, UploadInput } from "./shared/types";
import { Context } from "./shared/Context";
import { Upload } from "./shared/Upload";
import { Mapping } from "./shared/Mapping";
import { Validation } from "./shared/Validation";
import { Review } from "./shared/Review";
import { Comparison } from "./shared/Comparison";
import { Confirmation } from "./shared/Confirmation";
import { Results } from "./shared/Results";

const STEPPER: Array<{ stage: string; label: string }> = [
  { stage: "context", label: "Source" },
  { stage: "upload", label: "Upload" },
  { stage: "map", label: "Map" },
  { stage: "validate", label: "Validate" },
  { stage: "review", label: "Review" },
  { stage: "compare", label: "Compare" },
  { stage: "confirm", label: "Confirm" },
];

export interface ImportWizardProps {
  /** Restrict the offered sources (defaults to all three). */
  sources?: ImportSource[];
  /** Called after a successful commit so the host can refresh affected data. */
  onCommitted?: () => void;
}

export function ImportWizard({ sources, onCommitted }: ImportWizardProps) {
  const [state, dispatch] = useReducer(wizardReducer, INITIAL_WIZARD_STATE);
  const toast = useOptionalToast();

  const notify = useCallback(
    (message: string, variant: "success" | "error") => {
      toast?.addToast({ message, variant });
    },
    [toast],
  );

  // One JSON client wired with the session auth headers.
  const http = createJsonClient({ getHeaders: getAuthHeaders });

  const adapter = state.source ? buildAdapter(state.source, http) : null;

  const handleSelectSource = useCallback((source: ImportSource) => {
    dispatch({ type: "SELECT_SOURCE", source });
  }, []);

  const handleUpload = useCallback(
    async (input: UploadInput) => {
      if (!adapter) return;
      dispatch({ type: "PARSE_STARTED" });
      try {
        const parsed = await adapter.parse(input);
        dispatch({ type: "PARSE_SUCCEEDED", parsed });
      } catch (e) {
        dispatch({ type: "PARSE_FAILED", error: e instanceof Error ? e.message : "Could not parse the file." });
      }
    },
    [adapter],
  );

  const handleMappingResolved = useCallback((mapping: Record<string, string>) => {
    dispatch({ type: "MAPPING_RESOLVED", mapping });
  }, []);

  const handleValidate = useCallback(async () => {
    if (!adapter || !state.parsed) return;
    dispatch({ type: "VALIDATE_STARTED" });
    try {
      const validation = await adapter.validate(state.parsed);
      dispatch({ type: "VALIDATE_SUCCEEDED", validation });
    } catch (e) {
      dispatch({ type: "VALIDATE_FAILED", error: e instanceof Error ? e.message : "Validation failed." });
    }
  }, [adapter, state.parsed]);

  const handleCommit = useCallback(async () => {
    if (!adapter || !state.parsed || !state.validation) return;
    dispatch({ type: "COMMIT_STARTED" });
    try {
      const commit = await adapter.commit(state.parsed, state.validation, { skipInvalid: state.skipInvalid });
      if (commit.committed === false) {
        dispatch({ type: "COMMIT_FAILED", error: commit.reason ?? "Commit was refused." });
        notify(commit.reason ?? "Commit was refused.", "error");
        return;
      }
      dispatch({ type: "COMMIT_SUCCEEDED", commit });
      notify("Import committed successfully.", "success");
      // Refresh affected data through the host's existing mechanism. The
      // frontend never invalidates the catalog cache itself.
      onCommitted?.();
    } catch (e) {
      dispatch({ type: "COMMIT_FAILED", error: e instanceof Error ? e.message : "Commit failed." });
      notify(e instanceof Error ? e.message : "Commit failed.", "error");
    }
  }, [adapter, state.parsed, state.validation, state.skipInvalid, notify, onCommitted]);

  const handleReset = useCallback(() => {
    dispatch({ type: "RESET" });
  }, []);

  return (
    <div className="space-y-6" data-testid="import-wizard">
      <Stepper current={state.stage} />

      {state.stage === "context" && <Context onSelect={handleSelectSource} sources={sources} />}

      {state.stage === "upload" && state.source && (
        <Upload
          source={state.source}
          loading={state.loading}
          error={state.error}
          onSubmit={handleUpload}
          onBack={handleReset}
        />
      )}

      {state.stage === "map" && state.parsed && adapter && (
        <Mapping
          parsed={state.parsed}
          canonicalFields={adapter.canonicalFields}
          loading={state.loading}
          onConfirm={handleMappingResolved}
          onBack={() => dispatch({ type: "BACK" })}
        />
      )}

      {state.stage === "validate" && (
        <Validation
          loading={state.loading}
          error={state.error}
          validation={state.validation}
          onValidate={handleValidate}
          onContinue={() => dispatch({ type: "NEXT" })}
          onBack={() => dispatch({ type: "BACK" })}
        />
      )}

      {state.stage === "review" && state.validation && (
        <Review
          validation={state.validation}
          onBack={() => dispatch({ type: "BACK" })}
          onNext={() => dispatch({ type: "NEXT" })}
        />
      )}

      {state.stage === "compare" && state.validation && (
        <Comparison
          validation={state.validation}
          onBack={() => dispatch({ type: "BACK" })}
          onNext={() => dispatch({ type: "NEXT" })}
        />
      )}

      {state.stage === "confirm" && state.validation && state.source && (
        <Confirmation
          source={state.source}
          validation={state.validation}
          loading={state.loading}
          error={state.error}
          skipInvalid={state.skipInvalid}
          onSkipInvalidChange={(value) => dispatch({ type: "SET_SKIP_INVALID", value })}
          onConfirm={handleCommit}
          onBack={() => dispatch({ type: "BACK" })}
        />
      )}

      {state.stage === "results" && state.commit && (
        <Results commit={state.commit} onReset={handleReset} />
      )}
    </div>
  );
}

function Stepper({ current }: { current: string }) {
  const currentIndex = STEPPER.findIndex((s) => s.stage === current);
  return (
    <nav aria-label="Import progress" data-testid="import-wizard-stepper">
      <ol className="flex flex-wrap items-center gap-1 text-xs">
        {STEPPER.map((s, i) => {
          const done = currentIndex > i || current === "results";
          const active = current === s.stage;
          return (
            <li key={s.stage} className="flex items-center gap-1">
              <span
                className={`flex items-center gap-1 rounded-full px-2.5 py-1 font-medium ${
                  active
                    ? "bg-action-primary/15 text-action-primary"
                    : done
                    ? "text-action-success"
                    : "text-text-secondary"
                }`}
                aria-current={active ? "step" : undefined}
              >
                {done && !active ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
                {s.label}
              </span>
              {i < STEPPER.length - 1 && <span className="text-text-secondary">→</span>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
