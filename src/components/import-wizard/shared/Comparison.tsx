"use client";

/**
 * Comparison stage — before/after change summary.
 *
 * Presentation only. Renders the server-provided diff (System A per-item
 * `diff`) or the commit-effect summary (Systems B/C). Never fabricates a
 * before/after: when the server does not return diff data, the stage says so
 * instead of inventing values.
 */

import { GitCompare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { ValidationResult } from "../shared/types";

function formatValue(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "string") return v === "" ? "(empty)" : v;
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

interface DiffEntry {
  field: string;
  from: unknown;
  to: unknown;
}

export interface ComparisonProps {
  validation: ValidationResult;
  onBack: () => void;
  onNext: () => void;
}

export function Comparison({ validation, onBack, onNext }: ComparisonProps) {
  // Collect per-item diffs the server actually returned (System A). Systems
  // B/C return no per-row diff, so this stays empty and we render the
  // batch-effect summary instead — never a fabricated diff.
  const diffs = validation.rows
    .flatMap((r) => {
      if (!Array.isArray(r.diff)) return [];
      return (r.diff as DiffEntry[]).map((d) => ({ row: r.label, ...d }));
    })
    .slice(0, 200);

  const hasBatch = validation.batch?.code != null;

  return (
    <div className="space-y-4" data-testid="wizard-comparison">
      <Card>
        <CardContent className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-medium text-text-primary">
            <GitCompare className="h-4 w-4" />
            Change comparison
          </div>

          {diffs.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs" data-testid="wizard-comparison-table">
                <thead className="text-text-secondary">
                  <tr className="border-b border-border">
                    <th className="px-2 py-2 font-medium">Record</th>
                    <th className="px-2 py-2 font-medium">Field</th>
                    <th className="px-2 py-2 font-medium">Current</th>
                    <th className="px-2 py-2 font-medium">Proposed</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {diffs.map((d, i) => (
                    <tr key={i}>
                      <td className="px-2 py-2 text-text-secondary">{d.row}</td>
                      <td className="px-2 py-2 font-mono text-text-primary">{d.field}</td>
                      <td className="max-w-[200px] break-words px-2 py-2 text-text-secondary line-through">
                        {formatValue(d.from)}
                      </td>
                      <td className="max-w-[200px] break-words px-2 py-2 text-text-primary">
                        {formatValue(d.to)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-md border border-border bg-bg-base p-4 text-sm text-text-secondary" data-testid="wizard-comparison-empty">
              {hasBatch
                ? "This import creates a new staged batch. The server commits only the valid and warning rows in one transaction; error rows stay quarantined. No before/after diff is returned for new records."
                : "The server did not return a per-item diff for this payload. New records have no previous values; updates (when present) appear above after server validation."}
            </div>
          )}

          <div className="flex gap-2">
            <Button variant="ghost" onClick={onBack} data-testid="wizard-comparison-back">
              ← Back
            </Button>
            <Button onClick={onNext} data-testid="wizard-comparison-next">
              Continue to confirmation →
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
