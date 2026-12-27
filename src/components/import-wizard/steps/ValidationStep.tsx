// Stage 4 — Validate: trigger server validation; show results when present.
// Client never substitutes for server validation; re-validation is required
// after any server-side correction.
"use client";

import type { ReactElement } from "react";
import { Button } from "@/components/ui/button";
import type { ParseResult, ValidationResult } from "../shared/types";
import { IssuesTable } from "../IssuesTable";

interface ValidationStepProps {
  busy: boolean;
  error: string | null;
  parsed: ParseResult;
  validation: ValidationResult | null;
  mode: string;
  onRun: () => void;
  onReview: () => void;
  onBack: () => void;
}

export function ValidationStep({ busy, error, parsed, validation, mode, onRun, onReview, onBack }: ValidationStepProps): ReactElement {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-foreground">Validate</h2>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onBack} disabled={busy}>Back</Button>
          {validation && <Button onClick={onReview} disabled={busy}>Review</Button>}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
        <span>File: <span className="font-mono">{parsed.fileName}</span></span>
        <span>·</span>
        <span>Mode: <span className="font-mono">{mode}</span></span>
        <span>·</span>
        <span>{validation ? `${validation.summary.total} rows validated server-side` : "Not yet validated"}</span>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-action-danger/40 bg-action-danger/10 px-3 py-2 text-sm text-action-danger">
          {error}
        </div>
      )}

      {validation ? (
        <IssuesTable rows={validation.rows} summary={validation.summary} />
      ) : (
        <div className="flex flex-col items-start gap-3 rounded-xl border border-border bg-elevated p-4">
          <p className="text-sm text-text-muted">
            Run validation against the server. This checks ownership, expiry, duplicates, and field rules;
            invalid rows are reported for review and are never committed until confirmed.
          </p>
          <Button onClick={onRun} loading={busy} disabled={busy}>
            {busy ? "Validating…" : "Validate import"}
          </Button>
        </div>
      )}

      <div className="flex items-center justify-between">
        <span className="text-xs text-text-muted">
          {validation ? "After any correction, re-run validation before committing." : "No data is committed at this step."}
        </span>
        {validation && <Button variant="ghost" onClick={onRun} disabled={busy}>Re-validate</Button>}
      </div>
    </div>
  );
}