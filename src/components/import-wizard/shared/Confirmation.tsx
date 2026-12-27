"use client";

/**
 * Confirmation stage — explicit confirmation before any mutation.
 *
 * Presentation only. This is the single point where data is written, and only
 * after the operator explicitly confirms. The commit request is built by the
 * orchestrator from the adapter (System A: payload+mode+skipInvalid; Systems
 * B/C: batchCode only) — this component never assembles the request itself and
 * never resends rows. No retry/rollback/delete affordances live here.
 */

import { AlertTriangle, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { ImportSource, ValidationResult } from "../shared/types";

export interface ConfirmationProps {
  source: ImportSource;
  validation: ValidationResult;
  loading: boolean;
  error: string | null;
  skipInvalid: boolean;
  onSkipInvalidChange: (value: boolean) => void;
  onConfirm: () => void;
  onBack: () => void;
}

export function Confirmation({ source, validation, loading, error, skipInvalid, onSkipInvalidChange, onConfirm, onBack }: ConfirmationProps) {
  const isCsv = source === "students" || source === "staff";
  const showSkipInvalid = source === "academic-config";
  const willCommit = validation.summary.valid + validation.summary.warning;
  const quarantined = validation.summary.invalid;

  return (
    <div className="space-y-4" data-testid="wizard-confirmation">
      <Card>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-medium text-text-primary">
            <ShieldAlert className="h-4 w-4" />
            Confirm and commit
          </div>

          <p className="text-sm text-text-secondary">
            Committing writes to the database. This cannot be undone from this
            screen.
          </p>

          <div className="rounded-md border border-border bg-bg-base p-4 text-sm" data-testid="wizard-confirmation-summary">
            <ul className="space-y-1 text-text-primary">
              <li>
                <span className="text-action-success">{validation.summary.valid} valid</span>
                {validation.summary.warning > 0 && (
                  <>
                    {" + "}
                    <span className="text-action-warning">{validation.summary.warning} warning</span>
                  </>
                )}{" "}
                record{willCommit === 1 ? "" : "s"} will be committed.
              </li>
              {quarantined > 0 && (
                <li className="text-action-danger">
                  {quarantined} error row{quarantined === 1 ? "" : "s"} stay quarantined and are not
                  committed.
                </li>
              )}
              {isCsv && validation.batch?.code && (
                <li className="text-text-secondary">
                  Batch <span className="font-mono">{validation.batch.code}</span> (server-owned).
                </li>
              )}
            </ul>
          </div>

          {showSkipInvalid && (
            <label className="flex items-start gap-2 text-sm text-text-secondary">
              <input
                type="checkbox"
                checked={skipInvalid}
                onChange={(e) => onSkipInvalidChange(e.target.checked)}
                disabled={loading}
                data-testid="wizard-skip-invalid"
              />
              <span>
                Skip invalid rows — commit only valid rows; invalid rows are not written.
              </span>
            </label>
          )}

          {error && (
            <div
              className="flex items-start gap-2 rounded-md border border-action-danger/30 bg-action-danger/10 p-3 text-sm text-action-danger"
              role="alert"
              data-testid="wizard-confirmation-error"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex gap-2">
            <Button
              variant="danger"
              onClick={onConfirm}
              disabled={loading || willCommit === 0}
              loading={loading}
              data-testid="wizard-confirm-commit"
            >
              {loading ? "Committing…" : `Commit ${willCommit} record${willCommit === 1 ? "" : "s"}`}
            </Button>
            <Button variant="ghost" onClick={onBack} disabled={loading} data-testid="wizard-confirmation-back">
              ← Back
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
