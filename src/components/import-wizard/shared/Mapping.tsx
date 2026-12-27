"use client";

/**
 * Mapping stage — map CSV headers to canonical fields (CSV sources only).
 *
 * Presentation + the pure mapping helpers from ../mapping. This stage NEVER
 * mutates the payload and NEVER writes to the server: it only resolves the
 * header→field map the operator confirms. The authoritative parse and column
 * validation always happen server-side on /validate. Duplicate headers and
 * missing required columns block progression with a column-level message.
 */

import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  suggestMapping,
  isMappingComplete,
  type CanonicalField,
} from "../mapping";
import type { ParseResult } from "../shared/types";

export interface MappingProps {
  parsed: ParseResult;
  canonicalFields: CanonicalField[];
  loading: boolean;
  onConfirm: (mapping: Record<string, string>) => void;
  onBack: () => void;
}

export function Mapping({ parsed, canonicalFields, loading, onConfirm, onBack }: MappingProps) {
  const headers = parsed.headers ?? [];
  const suggestion = useMemo(
    () => suggestMapping(headers, canonicalFields),
    // `headers` is derived from `parsed` (stable per render of a given parsed
    // result); depend on `parsed` so the memo recomputes when the file changes
    // without tripping the logical-expression dependency warning.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [parsed, canonicalFields],
  );
  const [mapping, setMapping] = useState<Record<string, string>>(suggestion.mapping);

  const complete = isMappingComplete(mapping, canonicalFields);
  const duplicateHeaders = suggestion.duplicateHeaders;
  const missingRequired = canonicalFields
    .filter((f) => f.required && !Object.values(mapping).includes(f.key))
    .map((f) => f.label);

  function setFor(header: string, key: string) {
    setMapping((m) => ({ ...m, [header]: key }));
  }

  const canProceed = complete && duplicateHeaders.length === 0;

  return (
    <div className="space-y-4" data-testid="wizard-mapping">
      <Card>
        <CardContent className="space-y-4">
          <p className="text-sm text-text-secondary">
            Confirm how each column in your file maps to the fields this import
            expects. Unmapped columns are ignored by the server validator.
          </p>

          {duplicateHeaders.length > 0 && (
            <div
              className="flex items-start gap-2 rounded-md border border-action-danger/30 bg-action-danger/10 p-3 text-sm text-action-danger"
              role="alert"
              data-testid="wizard-mapping-duplicates"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Duplicate column header{duplicateHeaders.length === 1 ? "" : "s"}:{" "}
                {duplicateHeaders.join(", ")}. Rename them in your file before
                importing — the server cannot tell them apart.
              </span>
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs" data-testid="wizard-mapping-table">
              <thead className="text-text-secondary">
                <tr className="border-b border-border">
                  <th className="px-2 py-2 font-medium">Column in file</th>
                  <th className="px-2 py-2 font-medium">Maps to field</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {headers.map((h) => (
                  <tr key={h}>
                    <td className="px-2 py-2 font-mono text-text-primary">{h || "(blank)"}</td>
                    <td className="px-2 py-2">
                      <select
                        value={mapping[h] ?? ""}
                        onChange={(e) => setFor(h, e.target.value)}
                        className="rounded-md border border-border bg-bg-base px-2 py-1 text-xs text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
                        aria-label={`Map column ${h} to a field`}
                        data-testid={`wizard-mapping-select-${h}`}
                      >
                        <option value="">— not mapped —</option>
                        {canonicalFields.map((f) => (
                          <option key={f.key} value={f.key}>
                            {f.label}
                            {f.required ? " (required)" : ""}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {missingRequired.length > 0 && (
            <div
              className="flex items-start gap-2 rounded-md border border-action-warning/30 bg-action-warning/10 p-3 text-sm text-action-warning"
              role="alert"
              data-testid="wizard-mapping-missing"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Required field{missingRequired.length === 1 ? "" : "s"} not mapped:{" "}
                {missingRequired.join(", ")}.
              </span>
            </div>
          )}

          {complete && duplicateHeaders.length === 0 && (
            <div className="flex items-center gap-2 text-sm text-action-success" data-testid="wizard-mapping-ok">
              <CheckCircle2 className="h-4 w-4" />
              <span>All required fields are mapped.</span>
            </div>
          )}

          <div className="flex gap-2">
            <Button
              onClick={() => onConfirm(mapping)}
              disabled={!canProceed || loading}
              loading={loading}
              data-testid="wizard-mapping-confirm"
            >
              {canProceed ? "Continue to validation" : "Resolve required mappings to continue"}
            </Button>
            <Button variant="ghost" onClick={onBack} data-testid="wizard-mapping-back">
              ← Back
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
