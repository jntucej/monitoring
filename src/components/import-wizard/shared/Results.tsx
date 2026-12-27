"use client";

/**
 * Results stage — terminal success view after a committed import.
 *
 * Presentation only. Shows the server-provided commit summary verbatim, the
 * batch reference (Systems B/C), and download links ONLY for artifacts the
 * server actually returns. Never fabricates counts, audit references, or
 * export links. Offers no retry/rollback/delete — the import is done; a
 * correction is a new import.
 */

import { CheckCircle2, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { CommitResult } from "../shared/types";

export interface ResultsProps {
  commit: CommitResult;
  onReset: () => void;
}

export function Results({ commit, onReset }: ResultsProps) {
  const exports = commit.exports ?? {};
  const exportLinks: Array<{ label: string; href: string }> = [];
  if (exports.original) exportLinks.push({ label: "Original file", href: exports.original });
  if (exports.corrected) exportLinks.push({ label: "Corrected file", href: exports.corrected });
  if (exports.rejected) exportLinks.push({ label: "Rejected rows", href: exports.rejected });

  return (
    <div className="space-y-4" data-testid="wizard-results">
      <Card>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-2 text-action-success">
            <CheckCircle2 className="h-5 w-5" />
            <span className="text-base font-semibold">Import committed</span>
          </div>

          <p className="text-sm text-text-secondary">
            The server committed the valid records. Error rows (if any) remained
            quarantined and were not written.
          </p>

          {/* Server-provided summary, surfaced verbatim. No fabricated numbers. */}
          <div className="rounded-md border border-border bg-bg-base p-4" data-testid="wizard-results-summary">
            <SummaryValues value={commit.summary} />
          </div>

          {commit.auditRef && (
            <p className="text-xs text-text-secondary" data-testid="wizard-results-audit">
              Audit reference: <span className="font-mono">{commit.auditRef}</span>
            </p>
          )}

          {exportLinks.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-medium text-text-secondary">Downloads</span>
              <div className="flex flex-wrap gap-2">
                {exportLinks.map((l) => (
                  <a
                    key={l.label}
                    href={l.href}
                    download
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-primary hover:bg-bg-elevated"
                    data-testid={`wizard-results-export-${l.label}`}
                  >
                    <Download className="h-3.5 w-3.5" />
                    {l.label}
                  </a>
                ))}
              </div>
            </div>
          )}

          <Button variant="secondary" onClick={onReset} data-testid="wizard-results-reset">
            Start another import
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

/** Render a server summary object as key/value lines, verbatim. */
function SummaryValues({ value }: { value: Record<string, unknown> }) {
  const entries = Object.entries(value ?? {}).filter(
    ([, v]) => v === null || typeof v !== "object",
  );
  if (entries.length === 0) {
    return <span className="text-sm text-text-secondary">Committed.</span>;
  }
  return (
    <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
      {entries.map(([k, v]) => (
        <div key={k}>
          <dt className="text-[11px] uppercase tracking-wide text-text-secondary">{k}</dt>
          <dd className="font-semibold text-text-primary">{String(v)}</dd>
        </div>
      ))}
    </dl>
  );
}
