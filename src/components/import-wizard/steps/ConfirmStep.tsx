// Stage 7 — Confirm: explicit, consequential commit. Requires acknowledgment;
// never commits without it, and never claims success before the server does.
"use client";

import { useState, type ReactElement } from "react";
import { Button } from "@/components/ui/button";
import type { ValidationResult } from "../shared/types";

interface ConfirmStepProps {
  busy: boolean;
  error: string | null;
  validation: ValidationResult;
  mode: string;
  skipInvalid: boolean;
  onModeChange: (mode: string) => void;
  onSkipInvalidChange: (v: boolean) => void;
  onCommit: () => void;
  onBack: () => void;
}

export function ConfirmStep({ busy, error, validation, mode, skipInvalid, onModeChange, onSkipInvalidChange, onCommit, onBack }: ConfirmStepProps): ReactElement {
  const [acked, setAcked] = useState(false);
  const canCommit = acked && !busy && validation.summary.total > 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-foreground">Confirm commit</h2>
        <Button variant="ghost" onClick={onBack} disabled={busy}>Back</Button>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-action-danger/40 bg-action-danger/10 px-3 py-2 text-sm text-action-danger">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-border bg-elevated p-4">
        <h3 className="mb-2 text-sm font-semibold text-foreground">Commit summary</h3>
        <ul className="space-y-1 text-sm text-text-muted">
          <li>{validation.summary.total} row(s): {validation.summary.valid} valid, {validation.summary.warning} warning, {validation.summary.invalid} invalid.</li>
          <li>Mode: <span className="font-mono">{mode}</span></li>
          <li>Skip invalid rows: {skipInvalid ? "yes" : "no"}</li>
        </ul>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="text-sm text-foreground">
            Mode
            <select
              value={mode}
              onChange={(e) => onModeChange(e.target.value)}
              disabled={busy}
              className="ml-2 rounded-md border border-border bg-elevated px-2 py-1 text-xs text-foreground"
            >
              <option value="all">all</option>
              <option value="delta">delta</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={skipInvalid}
              onChange={(e) => onSkipInvalidChange(e.target.checked)}
              disabled={busy}
            />
            Skip invalid rows
          </label>
        </div>
      </div>

      <label className="flex items-start gap-2 text-sm text-foreground">
        <input
          type="checkbox"
          checked={acked}
          onChange={(e) => setAcked(e.target.checked)}
          disabled={busy}
          className="mt-0.5"
        />
        <span>
          I understand this commits the validated data server-side, that the operation is
          {skipInvalid ? " skipping invalid rows" : " including them"}, and that duplicates/atomicity
          rules are enforced by the server.
        </span>
      </label>

      <div className="flex items-center justify-between">
        <span className="text-xs text-text-muted">
          {canCommit ? "Ready to commit." : "Acknowledge and provide rows to commit."}
        </span>
        <Button onClick={onCommit} loading={busy} disabled={busy || !acked}>
          {busy ? "Committing…" : "Commit"}
        </Button>
      </div>
    </div>
  );
}