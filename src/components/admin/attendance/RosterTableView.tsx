// src/components/admin/attendance/RosterTableView.tsx
"use client";

/**
 * Daily attendance roster — TanStack Table headless engine rendered through
 * the repo's shared DataTable conventions (mobile card fallback preserved).
 *
 * Data comes from GET /api/admin/attendance/roster, driven by the shared
 * selected date + filters owned by the parent page. The calendar selection
 * drives this query; changing the selected date never creates a separate
 * attendance state.
 */
import { useEffect, useMemo, useState } from "react";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  flexRender,
  type ColumnDef,
} from "@tanstack/react-table";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  Loader2,
  Search,
  XCircle,
} from "lucide-react";
import { fetchAttendanceRoster } from "@/lib/attendance/api";
import {
  STATUS_TONE,
  type AttendanceStatus,
  type MemberType,
  type RosterRow,
  type RosterSummary,
} from "@/lib/attendance/types";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Status pill (reused from the existing admin attendance page's tone map)
// ---------------------------------------------------------------------------

export function StatusPill({ status }: { status: AttendanceStatus }) {
  const tone = STATUS_TONE[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold",
        tone.className,
      )}
    >
      {status === "present" ? (
        <CheckCircle2 className="size-3.5" aria-hidden="true" />
      ) : status === "absent" ? (
        <XCircle className="size-3.5" aria-hidden="true" />
      ) : status === "late" ? (
        <Clock className="size-3.5" aria-hidden="true" />
      ) : (
        <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      )}
      {tone.label}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

function fmtDuration(min: number | null): string {
  if (min == null) return "—";
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

const MEMBER_TYPES: Array<MemberType | "all"> = ["all", "student", "faculty", "staff", "security", "worker"];
const STATUSES: Array<AttendanceStatus | ""> = ["", "present", "late", "partial", "absent", "excused", "pending"];

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

interface Props {
  date: string; // YYYY-MM-DD — shared selected date, drives the roster query
  memberType?: MemberType | "all";
  onOpenMember: (row: RosterRow) => void;
}

export function RosterTableView({ date, memberType = "all", onOpenMember }: Props) {
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<AttendanceStatus | "">("");
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState<{ id: string; desc: boolean } | null>(null);
  const [limit] = useState(100);
  const [data, setData] = useState<{ rows: RosterRow[]; total: number; summary: RosterSummary } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  // Debounce the search box (matches the existing useDebounce pattern in the repo).
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch]);

  // Load the roster whenever the driving params change.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    fetchAttendanceRoster({
      date,
      memberType: memberType === "all" ? undefined : memberType,
      search: debouncedSearch || undefined,
      status: statusFilter || undefined,
      page,
      limit,
    }).then((res) => {
      if (cancelled) return;
      if (!res) {
        setError("Failed to load the daily roster");
        setLoading(false);
        return;
      }
      // Apply client-side sort when the column has a sort direction set.
      let rows = res.rows;
      if (sort) {
        const key = sort.id as keyof RosterRow;
        rows = [...res.rows].sort((a, b) => {
          const av = a[key];
          const bv = b[key];
          if (av == null && bv == null) return 0;
          if (av == null) return 1;
          if (bv == null) return -1;
          if (typeof av === "number" && typeof bv === "number") return sort.desc ? bv - av : av - bv;
          const as = String(av).toLowerCase();
          const bs = String(bv).toLowerCase();
          return sort.desc ? bs.localeCompare(as) : as.localeCompare(bs);
        });
      }
      setData({ rows, total: res.total, summary: res.summary });
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [date, memberType, debouncedSearch, statusFilter, page, limit, sort]);

  // TanStack column definitions.
  const columns = useMemo<ColumnDef<RosterRow>[]>(() => {
    return [
      { accessorKey: "identifier", header: "ID", size: 110 },
      { accessorKey: "name", header: "Name", size: 200 },
      { accessorKey: "memberType", header: "Type", size: 100 },
      { accessorKey: "department", header: "Department", size: 160 },
      { accessorKey: "sectionOrDesignation", header: "Section / Designation", size: 160 },
      {
        accessorKey: "firstIn",
        header: "First In",
        size: 120,
        enableSorting: true,
        cell: ({ getValue }) => fmtTime(getValue() as string | null),
      },
      {
        accessorKey: "lastOut",
        header: "Last Out",
        size: 120,
        enableSorting: true,
        cell: ({ getValue }) => fmtTime(getValue() as string | null),
      },
      {
        accessorKey: "durationMin",
        header: "Duration",
        size: 110,
        enableSorting: true,
        cell: ({ getValue }) => fmtDuration(getValue() as number | null),
      },
      {
        accessorKey: "status",
        header: "Status",
        size: 130,
        cell: ({ getValue }) => <StatusPill status={getValue() as AttendanceStatus} />,
      },
      {
        accessorKey: "source",
        header: "Source",
        size: 100,
        cell: ({ getValue }) => {
          const s = getValue() as RosterRow["source"];
          return (
            <span className="inline-flex items-center gap-1 text-xs text-text-muted">
              {s === "rfid" ? "RFID" : s === "manual" ? "Manual" : s === "mixed" ? "RFID + Manual" : "—"}
              {s === "manual" && <AlertTriangle className="size-3 text-action-warning" aria-hidden="true" />}
            </span>
          );
        },
      },
      {
        id: "actions",
        header: "Actions",
        size: 110,
        cell: ({ row }) => (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenMember(row.original);
            }}
            className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary"
          >
            View
          </button>
        ),
      },
    ];
  }, [onOpenMember]);

  const table = useReactTable({
    data: data?.rows ?? [],
    columns,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    state: {
      pagination: { pageIndex: page - 1, pageSize: limit },
      sorting: sort ? [{ id: sort.id, desc: sort.desc }] : [],
    },
    onSortingChange: (updater) => {
      const next = typeof updater === "function" ? updater(sort ? [{ id: sort.id, desc: sort.desc }] : []) : updater;
      setSort(next.length > 0 ? { id: next[0].id, desc: next[0].desc } : null);
    },
    onPaginationChange: (updater) => {
      const next = typeof updater === "function" ? updater({ pageIndex: page - 1, pageSize: limit }) : updater;
      setPage(next.pageIndex + 1);
    },
  });

  const handleExport = async () => {
    setExporting(true);
    try {
      const full = await fetchAttendanceRoster({
        date,
        memberType: memberType === "all" ? undefined : memberType,
        search: debouncedSearch || undefined,
        status: statusFilter || undefined,
        page: 1,
        limit: 1000,
      });
      if (!full) throw new Error("no data");
      const header = ["ID", "Name", "Type", "Department", "Section", "FirstIn", "LastOut", "DurationMin", "Status", "Source"];
      const lines = [header.join(",")];
      for (const r of full.rows) {
        lines.push(
          [r.identifier, r.name, r.memberType, r.department ?? "", r.sectionOrDesignation ?? "", r.firstIn ?? "", r.lastOut ?? "", String(r.durationMin ?? ""), r.status, r.source]
            .map((v) => `"${String(v).replace(/"/g, '""')}"`)
            .join(","),
        );
      }
      const blob = new Blob([lines.join("\n")], { type: "text/csv" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `attendance-${date}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  };

  const summary = data?.summary;

  return (
    <div className="space-y-3">
      {/* Filter bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-text-muted" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, ID, RFID…"
            aria-label="Search roster"
            className="min-h-11 w-full rounded-lg border border-border bg-bg-surface pr-3 pl-9 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring sm:min-h-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as AttendanceStatus | "")}
          aria-label="Filter by status"
          className="min-h-11 rounded-lg border border-border bg-bg-surface px-3 text-sm text-text-primary focus:outline-none focus:ring-2 focus:ring-focus-ring sm:min-h-9"
        >
          {STATUSES.map((s) => (
            <option key={s || "any"} value={s}>
              {s === "" ? "All statuses" : STATUS_TONE[s].label}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={handleExport}
          disabled={exporting}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border px-3 text-sm font-medium text-text-secondary transition-colors hover:bg-bg-elevated hover:text-text-primary disabled:opacity-50 sm:min-h-9"
        >
          {exporting ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : <Download className="size-4" aria-hidden="true" />}
          Export
        </button>
      </div>

      {/* Summary chips */}
      {summary && (
        <div className="flex flex-wrap gap-2 text-xs">
          <span className="rounded-full border border-border bg-bg-elevated px-2.5 py-1 text-text-secondary">
            <strong className="tabular-nums text-text-primary">{summary.total}</strong> total
          </span>
          <span className="rounded-full border border-action-success/25 bg-action-success/10 px-2.5 py-1 text-action-success">
            <strong className="tabular-nums">{summary.present}</strong> present
          </span>
          <span className="rounded-full border border-action-danger/25 bg-action-danger/10 px-2.5 py-1 text-action-danger">
            <strong className="tabular-nums">{summary.absent}</strong> absent
          </span>
          <span className="rounded-full border border-action-warning/25 bg-action-warning/10 px-2.5 py-1 text-action-warning">
            <strong className="tabular-nums">{summary.late}</strong> late
          </span>
          <span className="rounded-full border border-action-info/25 bg-action-info/10 px-2.5 py-1 text-action-info">
            <strong className="tabular-nums">{summary.excused}</strong> excused
          </span>
          {summary.pending > 0 && (
            <span className="rounded-full border border-border bg-bg-elevated px-2.5 py-1 text-text-muted">
              <strong className="tabular-nums">{summary.pending}</strong> pending
            </span>
          )}
        </div>
      )}

      {/* Table */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 p-10 text-sm text-text-muted">
          <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Loading roster…
        </div>
      ) : error ? (
        <div className="p-10 text-center text-sm text-action-danger">{error}</div>
      ) : (
        <>
          <div className="overflow-x-auto rounded-xl border border-border bg-bg-surface">
            <table className="w-full min-w-[880px] text-sm">
              <thead>
                {table.getHeaderGroups().map((hg) => (
                  <tr key={hg.id} className="border-b border-border bg-bg-elevated/50 text-left text-xs text-text-secondary uppercase tracking-wide">
                    {hg.headers.map((header) => (
                      <th key={header.id} className="sticky top-0 p-3 font-medium">
                        {header.isPlaceholder ? null : flexRender(header.column.columnDef.header, header.getContext())}
                      </th>
                    ))}
                  </tr>
                ))}
              </thead>
              <tbody>
                {table.getRowModel().rows.length === 0 ? (
                  <tr>
                    <td colSpan={columns.length} className="p-8 text-center text-text-muted">
                      No attendance records for this date.
                    </td>
                  </tr>
                ) : (
                  table.getRowModel().rows.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => onOpenMember(row.original)}
                      className="cursor-pointer border-b border-border/50 transition-colors last:border-0 hover:bg-bg-elevated/40"
                    >
                      {row.getVisibleCells().map((cell) => (
                        <td key={cell.id} className={cn("p-3", cell.column.id === "identifier" && "font-mono text-xs text-text-muted")}>
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Server-side pagination */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-muted">
            <span>
              Page {page} of {Math.max(1, Math.ceil((data?.total ?? 0) / limit))} — {data?.total ?? 0} record{(data?.total ?? 0) === 1 ? "" : "s"}
            </span>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="rounded-md border border-border px-2.5 py-1.5 transition-colors hover:bg-bg-elevated disabled:opacity-40"
              >
                Prev
              </button>
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                disabled={page >= Math.max(1, Math.ceil((data?.total ?? 0) / limit))}
                className="rounded-md border border-border px-2.5 py-1.5 transition-colors hover:bg-bg-elevated disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
