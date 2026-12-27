"use client";

/**
 * Validation stage — trigger and surface the server-side dry-run.
 *
 * Presentation only. The orchestrator calls the adapter's validate(); this
 * component shows the loading state, the server error (faithfully, never
 * fabricated), and a "continue to review" action once validation succeeds.
 * No client-side domain validation — the server is the authority.
 */

import { Loader2, AlertTriangle, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { ValidationResult } from "../shared/types";

export interface ValidationProps {
  loading: boolean;
  error: string | null;
  validation: ValidationResult | null;
  onValidate: () => void;
  onContinue: () => void;
  onBack: () => void;
}

export function Validation({ loading, error, validation, onValidate, onContinue, onBack }: ValidationProps) {
  const done = validation !== null;
  return (
    <div className="space-y-4" data-testid="wizard-validation">
      <Card>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-medium text-text-primary">
            <ShieldCheck className="h-4 w-4" />
            Server-side validation
          </div>
          <p className="text-sm text-text-secondary">
            {done
              ? "Validation completed. Review the results below before committing."
              : "Run a dry-run validation. Nothing is written — the server stages and reports, and only a later commit mutates data."}
          </p>

          {!done && !loading && (
            <Button onClick={onValidate} data-testid="wizard-validate-run">
              Run validation
            </Button>
          )}

          {loading && (
            <div className="flex items-center gap-2 text-sm text-text-secondary" data-testid="wizard-validate-loading">
              <Loader2 className="h-4 w-4 animate-spin" />
              Validating on the server…
            </div>
          )}

          {error && (
            <div
              className="flex items-start gap-2 rounded-md border border-action-danger/30 bg-action-danger/10 p-3 text-sm text-action-danger"
              role="alert"
              data-testid="wizard-validation-error"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {done && validation && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-testid="wizard-validation-summary">
                <Stat label="Total" value={validation.summary.total} />
                <Stat label="Valid" value={validation.summary.valid} tone="success" />
                <Stat label="Warning" value={validation.summary.warning} tone="warning" />
                <Stat label="Error" value={validation.summary.invalid} tone="danger" />
              </div>
              <Button onClick={onContinue} data-testid="wizard-validate-continue">
                Continue to review →
              </Button>
            </div>
          )}

          <Button variant="ghost" onClick={onBack} data-testid="wizard-validation-back">
            ← Back
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: "success" | "warning" | "danger" }) {
  const toneClass =
    tone === "success"
      ? "text-action-success"
      : tone === "warning"
      ? "text-action-warning"
      : tone === "danger"
      ? "text-action-danger"
      : "text-text-primary";
  return (
    <div className="rounded-md border border-border bg-bg-base p-3">
      <span className="block text-[11px] uppercase tracking-wide text-text-secondary">{label}</span>
      <span className={`text-lg font-bold ${toneClass}`}>{value}</span>
    </div>
  );
}
