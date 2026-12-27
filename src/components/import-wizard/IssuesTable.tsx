// Shared issue table + filters used by the validation/review stages.
"use client";

import { useMemo, useState, type ReactElement } from "react";
import type { ReviewRow, ValidationSummary } from "../shared/types";
import { SummaryCards, StatusPill } from "../ui-utils";
import { Badge } from "@/components/ui/badge";

export type RowFilter = "all" | "valid" | "warning" | "invalid";

interface IssuesTableProps {
  rows: ReviewRow[];
  summary?: ValidationSummary;
  emptyMessage?: string;
}

export function IssuesTable({ rows, summary, emptyMessage = "No rows to display." }: IssuesTableProps): ReactElement {
  const [filter, setFilter] = useState<RowFilter>("all");

  const visible = useMemo(() => {
    if (filter === "all") return rows;
    return rows.filter((r) => r.status === filter);
  }, [rows, filter]);

  const counts = useMemo(() => {
    const c: Record<RowFilter, number> = { all: rows.length, valid: 0, warning: 0, invalid: 0 };
    for (const r of rows) c[r.status] += 1;
    return c;
  }, [rows]);

  const filters: { key: RowFilter; label: string }[] = [
    { key: "all", label: `All (${counts.all})` },
    { key: "valid", label: `Valid (${counts.valid})` },
    { key: "warning", label: `Warning (${counts.warning})` },
    { key: "invalid", label: `Invalid (${counts.invalid})` },
  ];

  return (
    <div className="space-y-3">
      {summary && <SummaryCards summary={summary as unknown as Record<string, unknown>} />}

      <div role="tablist" aria-label="Filter rows by status" className="flex flex-wrap gap-1">
        {filters.map((f) => (
          <button
            key={f.key}
            type="button"
            role="tab"
            aria-selected={filter === f.key}
            onClick={() => setFilter(f.key)}
            className={`rounded-md px-2.5 py-1 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary ${
              filter === f.key
                ? "bg-action-primary/10 text-action-primary"
                : "text-text-muted hover:bg-surface-hover"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-sm text-text-muted">
          {emptyMessage}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-text-muted">
                <th scope="col" className="px-2 py-1.5 font-medium">Row</th>
                <th scope="col" className="px-2 py-1.5 font-medium">Record</th>
                <th scope="col" className="px-2 py-1.5 font-medium">Status</th>
                <th scope="col" className="px-2 py-1.5 font-medium">Issues</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id} className="border-b border-border align-top">
                  <td className="px-2 py-2 font-mono text-xs text-text-muted">{r.index || "—"}</td>
                  <td className="max-w-[22rem] px-2 py-2 font-medium">{r.label}</td>
                  <td className="px-2 py-2"><StatusPill status={r.status} /></td>
                  <td className="px-2 py-2">
                    {r.issues.length === 0 ? (
                      <span className="text-text-muted">—</span>
                    ) : (
                      <details>
                        <summary className="cursor-pointer text-xs text-action-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-primary">
                          {r.issues.length} issue{r.issues.length > 1 ? "s" : ""}
                        </summary>
                        <ul className="mt-1 space-y-1">
                          {r.issues.map((iss, i) => (
                            <li key={i} className="text-xs text-text-muted">
                              <Badge variant={iss.severity === "error" ? "error" : "dayout"} dot>
                                {iss.severity}
                              </Badge>{" "}
                              <span className="text-foreground">{iss.message}</span>
                              {iss.column && <span className="font-mono"> ({iss.column})</span>}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}