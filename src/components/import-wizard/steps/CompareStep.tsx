// Stage 6 — Compare: before/after or impact summary. Uses only server-provided
// data (diffs when the adapter returns them); no fabricated counts.
"use client";

import type { ReactElement } from "react";
import { Button } from "@/components/ui/button";
import type { ValidationResult } from "../shared/types";
import { SummaryCards } from "../ui-utils";

interface CompareStepProps {
  validation: ValidationResult;
  onConfirm: () => void;
  onBack: () => void;
}

export function CompareStep({ validation, onConfirm, onBack }: CompareStepProps): ReactElement {
  const hasDiff = validation.rows.some((r) => r.before || r.after || r.diff);
  const summary = validation.summary as unknown as Record<string, unknown>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-foreground">Compare</h2>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onBack} disabled={false}>Back</Button>
          <Button onClick={onConfirm}>Confirm commit</Button>
        </div>
      </div>

      <SummaryCards summary={summary} />

      <div className="rounded-xl border border-border bg-elevated p-4">
        <h3 className="mb-1 text-sm font-semibold text-foreground">Impact</h3>
        <ul className="space-y-1 text-sm text-text-muted">
          <li>{validation.summary.total} row(s) in scope; {validation.summary.valid} valid, {validation.summary.warning} warning, {validation.summary.invalid} invalid.</li>
          {validation.summary.skipped !== undefined && <li>{validation.summary.skipped} skipped (server policy).</li>}
          <li>Commit is atomic per category and idempotent; duplicates are handled server-side.</li>
          {hasDiff && <li>Before/after diffs are shown per row in review where the server provides them.</li>}
        </ul>
      </div>

      <p className="text-xs text-text-muted">
        Next is an explicit confirmation. Nothing is committed until you press Commit on the next screen.
      </p>
    </div>
  );
}