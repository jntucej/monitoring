"use client";

/**
 * IdentityDataTable — reusable, typed, responsive table.
 * Supports column visibility (basic), sorting, selection, and a bulk-action
 * toolbar slot. No external table lib — plain HTML with design tokens.
 */

import { ReactNode, useMemo, useState } from "react";

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  sortable?: boolean;
  defaultHidden?: boolean;
  width?: string;
}

export function IdentityDataTable<T>({
  columns,
  rows,
  rowKey,
  sortKey,
  sortDir,
  onSort,
  selected,
  onToggleSelect,
  onToggleSelectAll,
  toolbar,
  emptyState,
  loading,
}: {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  sortKey?: string;
  sortDir?: "asc" | "desc";
  onSort?: (key: string, dir: "asc" | "desc") => void;
  selected?: Set<string>;
  onToggleSelect?: (key: string) => void;
  onToggleSelectAll?: () => void;
  toolbar?: ReactNode;
  emptyState?: ReactNode;
  loading?: boolean;
}) {
  const [hidden, setHidden] = useState<Set<string>>(
    () => new Set(columns.filter((c) => c.defaultHidden).map((c) => c.key))
  );

  const visible = useMemo(
    () => columns.filter((c) => !hidden.has(c.key)),
    [columns, hidden]
  );

  if (loading) {
    return <div className="py-8 text-center text-sm text-text-muted">Loading…</div>;
  }
  if (rows.length === 0) {
    return emptyState ?? <div className="py-8 text-center text-sm text-text-muted">No records.</div>;
  }

  return (
    <div>
      {toolbar && <div className="mb-3">{toolbar}</div>}
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full min-w-[640px] text-left text-sm">
          <thead className="border-b border-border bg-bg-elevated/60">
            <tr>
              {onToggleSelectAll && (
                <th className="w-10 px-3 py-2.5">
                  <input
                    type="checkbox"
                    aria-label="Select all"
                    checked={selected?.size === rows.length && rows.length > 0}
                    onChange={onToggleSelectAll}
                    className="accent-action-primary"
                  />
                </th>
              )}
              {visible.map((c) => (
                <th
                  key={c.key}
                  style={{ width: c.width }}
                  className="px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-text-muted"
                >
                  {c.sortable && onSort ? (
                    <button
                      type="button"
                      onClick={() =>
                        onSort(c.key, sortKey === c.key && sortDir === "asc" ? "desc" : "asc")
                      }
                      className={`hover:text-text-primary ${sortKey === c.key ? "text-text-primary" : ""}`}
                    >
                      {c.header}
                      {sortKey === c.key && <span aria-hidden> {sortDir === "desc" ? "↓" : "↑"}</span>}
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((row) => {
              const key = rowKey(row);
              return (
                <tr key={key} className="hover:bg-bg-elevated/40 transition-colors">
                  {onToggleSelect && (
                    <td className="px-3 py-2.5">
                      <input
                        type="checkbox"
                        aria-label={`Select row ${key}`}
                        checked={selected?.has(key) ?? false}
                        onChange={() => onToggleSelect(key)}
                        className="accent-action-primary"
                      />
                    </td>
                  )}
                  {visible.map((c) => (
                    <td key={c.key} className="px-3 py-2.5 align-middle">
                      {c.render(row)}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
