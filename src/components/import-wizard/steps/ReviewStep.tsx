// Stage 5 — Review: inspect validated rows and issues. Corrections are server-side
// only; anything here is re-validated before it can reach compare/commit.
"use client";

import type { ReactElement } from "react";
import { Button } from "@/components/ui/button";
import type { ValidationResult } from "../shared/types";
import { IssuesTable } from "../IssuesTable";

interface ReviewStepProps {
  busy: boolean;
  error: string | null;
  validation: ValidationResult;
  onCompare: () => void;
  onRevalidate: () => void;
  onBack: () => void;
}

export function ReviewStep({ busy, error, validation, onCompare, onRevalidate, onBack }: ReviewStepProps): ReactElement {
  const hasInvalid = validation.summary.invalid > 0;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-foreground">Review</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" onClick={onBack} disabled={busy}>Back</Button>
          <Button variant="ghost" onClick={onRevalidate} loading={busy} disabled={busy}>Re-validate</Button>
          <Button onClick={onCompare} disabled={busy}>Compare</Button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-action-danger/40 bg-action-danger/10 px-3 py-2 text-sm text-action-danger">
          {error}
        </div>
      )}

      <p className="text-sm text-text-muted">
        These results come from the server. If you need to change data, upload a corrected file and re-validate;
        this wizard never edits server data locally. {hasInvalid ? "There are invalid rows to address." : "All rows are valid or warned."}
      </p>

      <IssuesTable rows={validation.rows} summary={validation.summary} />
    </div>
  );
}