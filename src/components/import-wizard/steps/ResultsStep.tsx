// Stage 8 — Results: completion summary with server-provided audit reference.
// Never fabricates counts or success; reflects the commit result only.
"use client";

import type { ReactElement } from "react";
import { Button } from "@/components/ui/button";
import type { CommitResult } from "../shared/types";
import { Badge } from "@/components/ui/badge";

interface ResultsStepProps {
  commit: CommitResult;
  onReset: () => void;
}

export function ResultsStep({ commit, onReset }: ResultsStepProps): ReactElement {
  const summary = commit.summary as unknown as Record<string, unknown>;
  const committed = commit.committed ?? commit.ok;
  const written = commit.written ?? null;
  const writtenTotal =
    written !== null
      ? Object.values(written).reduce<number>((sum, value) => sum + (Number(value) || 0), 0)
      : null;
  const auditRef = commit.auditRef ?? commit.transactionId;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-base font-semibold text-foreground">Results</h2>
        <Badge variant={committed ? "success" : "error"} dot>{committed ? "Committed" : "Not committed"}</Badge>
      </div>

      <div className="rounded-xl border border-border bg-elevated p-4">
        <h3 className="mb-1 text-sm font-semibold text-foreground">Commit summary</h3>
        <ul className="space-y-1 text-sm text-text-muted">
          {writtenTotal !== null && <li>Committed records: {writtenTotal}</li>}
          {!committed && commit.reason && <li>Reason: {commit.reason}</li>}
          {summary.total !== undefined && (
            <li>Total: {Number(summary.total)} · Valid: {Number(summary.valid ?? 0)} · Invalid: {Number(summary.invalid ?? 0)}</li>
          )}
          {summary.skipped !== undefined && <li>Skipped: {Number(summary.skipped)}</li>}
          {summary.committed !== undefined && <li>Committed: {Number(summary.committed)}</li>}
        </ul>
      </div>

      {auditRef && (
        <div className="rounded-lg border border-border bg-surface px-3 py-2">
          <div className="text-[11px] uppercase tracking-wide text-text-muted">Audit reference</div>
          <div className="font-mono text-sm text-foreground">{auditRef}</div>
        </div>
      )}

      {commit.exports && (
        <div className="text-sm text-text-muted">
          Exported files are available from the server response where supported.
        </div>
      )}

      <div className="flex items-center justify-between">
        <span className="text-xs text-text-muted">
          Committed data is authoritative. Re-validate any corrections with a new import.
        </span>
        <Button onClick={onReset}>Start a new import</Button>
      </div>
    </div>
  );
}