// Shared presentational helpers for the import wizard steps.
import type { ReactElement } from "react";
import { Badge } from "@/components/ui/badge";
import { detectDuplicateHeaders, suggestMapping, type CanonicalField } from "./mapping";

/** Turn an unknown thrown value into a safe, non-leaky user message. */
export function humanizeError(e: unknown): string {
  if (e instanceof Error && e.message) return e.message;
  if (typeof e === "string" && e) return e;
  return "Something went wrong. Please try again.";
}

/** Auto-suggest a header→field map and surface duplicates/missing required. */
export function suggestFor(headers: string[], fields: CanonicalField[]) {
  const base = suggestMapping(headers, fields);
  return {
    mapping: base.mapping,
    missingRequired: base.missingRequired,
    ambiguous: base.ambiguous,
    duplicateHeaders: detectDuplicateHeaders(headers),
  };
}

const STATUS_STYLES: Record<string, { variant: "success" | "error" | "dayout"; label: string }> = {
  valid: { variant: "success", label: "Valid" },
  valid_pending: { variant: "success", label: "Valid (pending)" },
  warning: { variant: "dayout", label: "Warning" },
  invalid: { variant: "error", label: "Invalid" },
  error: { variant: "error", label: "Error" },
  pending: { variant: "dayout", label: "Pending" },
  committed: { variant: "success", label: "Committed" },
  failed: { variant: "error", label: "Failed" },
  skipped: { variant: "dayout", label: "Skipped" },
};

export function StatusPill({ status }: { status: string }): ReactElement {
  const meta = STATUS_STYLES[status.toLowerCase()] ?? { variant: "dayout", label: status };
  return (
    <Badge variant={meta.variant} dot>
      {meta.label}
    </Badge>
  );
}

export function SummaryCards({ summary }: { summary: Record<string, unknown> }): ReactElement {
  const total = Number(summary.total ?? 0);
  const valid = Number(summary.valid ?? summary.success ?? 0);
  const warning = Number(summary.warning ?? 0);
  const invalid = Number(summary.invalid ?? summary.error ?? 0);
  const items = [
    { label: "Total", value: total },
    { label: "Valid", value: valid, tone: "text-action-success" },
    { label: "Warning", value: warning, tone: "text-action-warning" },
    { label: "Invalid", value: invalid, tone: "text-action-danger" },
  ];
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="list" aria-label="Validation summary">
      {items.map((it) => (
        <div key={it.label} role="listitem" className="rounded-lg border border-border bg-elevated px-3 py-2">
          <div className="text-[11px] uppercase tracking-wide text-text-muted">{it.label}</div>
          <div className={`text-xl font-semibold ${it.tone ?? "text-foreground"}`}>{it.value}</div>
        </div>
      ))}
    </div>
  );
}