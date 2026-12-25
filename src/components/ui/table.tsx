"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight } from "lucide-react";

type Column<T> = {
  key: string;
  header: string;
  render?: (row: T) => React.ReactNode;
  sortable?: boolean;
  className?: string;
};

type Pagination = {
  page: number;
  limit: number;
  total: number;
};

type TableProps<T> = {
  columns?: Column<T>[];
  data?: T[];
  onRowClick?: (row: T) => void;
  rowKey?: (row: T) => string;
  className?: string;
  pagination?: Pagination;
  onPageChange?: (page: number) => void;
  loading?: boolean;
  emptyMessage?: string;
  children?: React.ReactNode;
};

function Table<T extends Record<string, any>>({
  columns = [],
  data = [] as T[],
  onRowClick,
  rowKey,
  className,
  pagination,
  onPageChange,
  loading = false,
  emptyMessage = "No records found",
  children,
}: TableProps<T>) {
  // Raw-table usage: system-admin pages render <TableHeader>/<TableBody>
  // children directly instead of the data-driven columns/data API.
  if (children !== undefined) {
    return (
      <div className={cn("overflow-x-auto rounded-lg border border-border bg-bg-surface", className)}>
        <table className="w-full text-sm min-w175">{children}</table>
      </div>
    );
  }
  const getRowValue = (row: T, col: Column<T>): any => {
    const val = row[col.key as keyof T];
    if (col.render) return col.render(row);
    return val;
  };

  return (
    <div className={cn("overflow-x-auto rounded-lg border border-border bg-bg-surface", className)}>
      <table className="w-full text-sm min-w175">
        <thead>
          <tr className="border-b border-border bg-bg-elevated/30">
            {columns.map((col) => (
              <th
                key={col.key}
                className={cn(
                  "px-4 py-3 text-left text-xs font-medium text-text-muted uppercase tracking-wider",
                  col.className
                )}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.length === 0 ? (
            <tr>
              <td colSpan={columns.length} className="px-4 py-8 text-center text-text-muted">
                {loading ? "Loading..." : emptyMessage}
              </td>
            </tr>
          ) : (
            data.map((row, i) => (
              <tr
                key={rowKey ? rowKey(row) : i}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                className={cn(
                  "border-b border-border/40 last:border-0 transition-colors",
                  onRowClick && "cursor-pointer hover:bg-bg-elevated/40"
                )}
              >
                {columns.map((col) => (
                  <td key={col.key} className="px-4 py-3 text-text-primary">
                    {getRowValue(row, col)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
      {pagination && onPageChange && (
        <div className="surface-card flex items-center justify-between px-4 py-3 text-xs text-text-muted">
          <span>
            {(pagination.page - 1) * pagination.limit + 1}-
            {Math.min(pagination.page * pagination.limit, pagination.total)} of {pagination.total}
          </span>
          <div className="flex items-center gap-1">
            <button
              onClick={() => onPageChange(Math.max(1, pagination.page - 1))}
              disabled={pagination.page === 1}
              className="surface-card p-1 hover:bg-bg-elevated disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="size-3.5" />
            </button>
            <span className="px-2">
              Page {pagination.page} of {Math.ceil(pagination.total / pagination.limit) || 1}
            </span>
            <button
              onClick={() => onPageChange(pagination.page + 1)}
              disabled={pagination.page * pagination.limit >= pagination.total}
              className="surface-card p-1 hover:bg-bg-elevated disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight className="size-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export { Table };
export type { Column, TableProps };

/* ------------------------------------------------------------------ */
/* Headless sub-parts used by system-admin pages. The full Table above */
/* is data-driven; these raw primitives mirror the shadcn shape.      */
/* ------------------------------------------------------------------ */

export function TableHeader({ children, className }: { children: React.ReactNode; className?: string }) {
  return <thead className={className}>{children}</thead>;
}

export function TableBody({ children, className }: { children: React.ReactNode; className?: string }) {
  return <tbody className={className}>{children}</tbody>;
}

export function TableRow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <tr className={cn("border-b border-border/40 last:border-0 transition-colors hover:bg-bg-elevated/40", className)}>
      {children}
    </tr>
  );
}

export function TableHead({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <th className={cn("px-4 py-3 text-left text-xs font-medium text-text-muted uppercase tracking-wider", className)}>
      {children}
    </th>
  );
}

export function TableCell({ children, className }: { children: React.ReactNode; className?: string }) {
  return <td className={cn("px-4 py-3 text-text-primary", className)}>{children}</td>;
}
