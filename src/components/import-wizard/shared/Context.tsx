"use client";

/**
 * Context stage — choose which import system to run.
 *
 * Presentation only. The orchestrator owns the lifecycle; this component just
 * renders the available sources and emits the selection. No domain rules, no
 * API calls, no localStorage.
 */

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { ImportSource } from "../shared/types";
import { SOURCE_LABELS, SOURCE_ORDER } from "../adapters";

const SOURCE_DESCRIPTIONS: Record<ImportSource, string> = {
  "academic-config": "Regulations, per-semester courses, and faculty assignments as a JSON payload. Validated and committed atomically by the server.",
  students: "Bulk student records via CSV. The server stages and quarantines bad rows; you commit the clean batch.",
  staff: "Bulk staff / employee records via CSV. The server stages and quarantines bad rows; you commit the clean batch.",
};

export interface ContextProps {
  onSelect: (source: ImportSource) => void;
  /** Sources to offer (defaults to all). */
  sources?: ImportSource[];
}

export function Context({ onSelect, sources }: ContextProps) {
  const list = sources ?? SOURCE_ORDER;
  return (
    <div className="space-y-3" data-testid="wizard-context">
      <p className="text-sm text-text-secondary">
        Choose the import you want to run. Each system keeps its own validation
        and commit rules — nothing is shared between them.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((source) => (
          <Card
            key={source}
            role="button"
            tabIndex={0}
            aria-label={`Select ${SOURCE_LABELS[source]} import`}
            className="cursor-pointer transition hover:border-action-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus-ring"
            onClick={() => onSelect(source)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelect(source);
              }
            }}
            data-testid={`wizard-source-${source}`}
          >
            <CardHeader>
              <CardTitle className="text-base">{SOURCE_LABELS[source]}</CardTitle>
              <CardDescription>{SOURCE_DESCRIPTIONS[source]}</CardDescription>
            </CardHeader>
            <CardContent>
              <span className="text-xs font-medium text-action-primary">
                Select →
              </span>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
