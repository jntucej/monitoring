"use client";

/**
 * Review stage — per-row / per-item validation results.
 *
 * Presentation only. Renders the server's authoritative per-row/per-item
 * verdicts with filterable status and row-level + field-level issues. No
 * client-side domain rules: every status and message comes from the server
 * response the adapter mapped. ERROR rows are clearly marked — they are
 * quarantined server-side and never reach a commit.
 */

import { useMemo, useState } from "react";
import { AlertTriangle, XCircle, CheckCircle2, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DataTable, type Column } from "@/components/ui/DataTable";
import type { ReviewRow, RowStatus, ValidationResult } from "../shared/types";

type FilterStatus = "all" | RowStatus;

export interface ReviewProps {
  validation: ValidationResult;
  onBack: () => void;
  onNext: () => void;
}

const STATUS_META: Record<RowStatus, { label: string; icon: typeof CheckCircle2; className: string }> = {
  valid: { label: "Valid", icon: CheckCircle2, className: "text-action-success" },
  warning: { label: "Warning", icon: AlertTriangle, className: "text-action-warning" },
  invalid: { label: "Error", icon: XCircle, className: "text-action-danger" },
};

export function Review({ validation, onBack, onNext }: ReviewProps) {
  const [filter, setFilter] = useState<FilterStatus>("all");

  const rows = useMemo(() => {
    if (filter === "all") return validation.rows;
    return validation.rows.filter((r) => r.status === filter);
  }, [validation.rows, filter]);

  const columns: Column<ReviewRow>[] = [
    {
      header: "#",
      accessor: (r) => <span className="font-mono text-text-secondary">{r.index}</span>,
    },
    {
      header: "Record",
      accessor: (r) => <span className="font-medium text-text-primary">{r.label}</span>,
    },
    {
      header: "Status",
      accessor: (r) => {
        const meta = STATUS_META[r.status];
        const Icon = meta.icon;
        return (
          <span className={`inline-flex items-center gap-1 ${meta.className}`}>
            <Icon className="h-3.5 w-3.5" />
            {meta.label}
          </span>
        );
      },
    },
    {
      header: "Issues",
      accessor: (r) =>
        r.issues.length === 0 ? (
          <span className="text-text-secondary">—</span>
        ) : (
          <ul className="space-y-0.5">
            {r.issues.slice(0, 3).map((issue, i) => (
              <li
                key={i}
                className={issue.severity === "error" ? "text-action-danger" : "text-action-warning"}
              >
                {issue.column ? <span className="font-mono">[{issue.column}] </span> : null}
                {issue.message}
              </li>
            ))}
            {r.issues.length > 3 && (
              <li className="text-text-secondary">+{r.issues.length - 3} more…</li>
            )}
          </ul>
        ),
    },
  ];

  return (
    <div className="space-y-4" data-testid="wizard-review">
      <Card>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-medium text-text-primary">
              <Filter className="h-4 w-4" />
              Review {validation.rows.length} record{validation.rows.length === 1 ? "" : "s"}
            </div>
            <div className="flex gap-1" role="group" aria-label="Filter rows by status">
              {(["all", "valid", "warning", "invalid"] as FilterStatus[]).map((s) => (
                <Button
                  key={s}
                  size="sm"
                  variant={filter === s ? "primary" : "ghost"}
                  onClick={() => setFilter(s)}
                  data-testid={`wizard-review-filter-${s}`}
                >
                  {s === "all" ? "All" : STATUS_META[s as RowStatus].label}
                </Button>
              ))}
            </div>
          </div>

          {validation.summary.invalid > 0 && (
            <div
              className="flex items-start gap-2 rounded-md border border-action-danger/30 bg-action-danger/10 p-3 text-sm text-action-danger"
              role="alert"
              data-testid="wizard-review-error-note"
            >
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                {validation.summary.invalid} row{validation.summary.invalid === 1 ? "" : "s"} failed
                validation. These are quarantined by the server and will NOT be committed. Correct
                them and re-upload to create a new batch.
              </span>
            </div>
          )}

          <DataTable
            columns={columns}
            data={rows}
            keyExtractor={(r) => r.id}
            emptyMessage={filter === "all" ? "No records to review." : `No ${filter} records.`}
            mobileLayout="table"
          />

          <div className="flex gap-2">
            <Button variant="ghost" onClick={onBack} data-testid="wizard-review-back">
              ← Back
            </Button>
            <Button onClick={onNext} data-testid="wizard-review-next">
              Compare changes →
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
