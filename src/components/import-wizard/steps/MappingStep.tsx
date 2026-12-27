// Stage 3 — Map: automatic/manual column mapping with duplicate-header and
// missing-required feedback. Forwards only explicit mappings to the server path.
"use client";

import { useMemo, useState, type ReactElement } from "react";
import { Button } from "@/components/ui/button";
import type { ParseResult } from "../shared/types";
import { suggestFor } from "../ui-utils";
import type { CanonicalField } from "../mapping";

interface MappingStepProps {
  parsed: ParseResult;
  canonicalFields: CanonicalField[];
  onDone: (mapping: Record<string, string>) => void;
  onBack: () => void;
}

export function MappingStep({ parsed, canonicalFields, onDone, onBack }: MappingStepProps): ReactElement {
  const auto = useMemo(
    () => suggestFor(parsed.headers ?? [], canonicalFields),
    [parsed.headers, canonicalFields],
  );
  const [mapping, setMapping] = useState<Record<string, string>>(() => ({ ...auto.mapping }));

  const duplicateHeaders = useMemo(() => suggestFor(parsed.headers ?? [], canonicalFields).duplicateHeaders, [parsed.headers, canonicalFields]);
  const missingRequired = useMemo(() => {
    const bound = new Set(Object.values(mapping));
    return canonicalFields.filter((f) => f.required && !bound.has(f.key)).map((f) => f.key);
  }, [mapping, canonicalFields]);
  const canContinue = duplicateHeaders.length === 0 && missingRequired.length === 0;

  function setHeader(header: string, field: string) {
    setMapping((prev) => {
      const next = { ...prev };
      // Unbind any other header that currently points at this field (one-to-one).
      for (const [h, f] of Object.entries(next)) {
        if (h !== header && f === field) delete next[h];
      }
      if (field) next[header] = field;
      else delete next[header];
      return next;
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-foreground">Map columns</h2>
        <div className="flex gap-2">
          <Button variant="ghost" onClick={() => setMapping({ ...auto.mapping })} disabled={!auto.mapping || Object.keys(auto.mapping).length === 0}>
            Auto-map
          </Button>
          <Button variant="ghost" onClick={onBack} disabled={false}>Back</Button>
        </div>
      </div>

      <p className="text-sm text-text-muted">
        File <span className="font-mono">{parsed.fileName}</span> · {parsed.headers?.length ?? 0} columns.
        Map each column to a field. You can adjust the auto-suggestion; the server still re-validates everything.
      </p>

      {duplicateHeaders.length > 0 && (
        <div role="alert" className="rounded-lg border border-action-warning/40 bg-action-warning/10 px-3 py-2 text-sm text-action-warning">
          Duplicate headers: {duplicateHeaders.join(", ")}. Remove or rename them before validating.
        </div>
      )}

      {missingRequired.length > 0 && (
        <div role="alert" className="rounded-lg border border-action-warning/40 bg-action-warning/10 px-3 py-2 text-sm text-action-warning">
          Missing required fields: {missingRequired.join(", ")}.
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-text-muted">
              <th scope="col" className="px-2 py-1.5 font-medium">CSV column</th>
              <th scope="col" className="px-2 py-1.5 font-medium">Maps to</th>
            </tr>
          </thead>
          <tbody>
            {(parsed.headers ?? []).map((header) => (
              <tr key={header} className="border-b border-border">
                <td className="px-2 py-2 font-mono text-xs">{header}</td>
                <td className="px-2 py-2">
                  <select
                    aria-label={`Map column ${header}`}
                    value={mapping[header] ?? ""}
                    onChange={(e) => setHeader(header, e.target.value)}
                    className="rounded-md border border-border bg-elevated px-2 py-1 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary"
                  >
                    <option value="">— unmapped —</option>
                    {canonicalFields.map((f) => (
                      <option key={f.key} value={f.key}>
                        {f.label} {f.required ? "*" : ""}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs text-text-muted">
          Required fields: {canonicalFields.filter((f) => f.required).map((f) => f.label).join(", ")}
        </span>
        <Button onClick={() => onDone(mapping)} disabled={!canContinue} loading={false}>
          Continue
        </Button>
      </div>
    </div>
  );
}