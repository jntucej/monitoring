"use client";

/**
 * ImportHistoryPanel — READ-ONLY view of previous import batches.
 *
 * Surfaces /api/admin/imports/history (import_batches: staff + admin-student
 * validate/commit workflows). Pure observability — deliberately NO action
 * controls: no retry, rollback, delete, reprocess, or edit. Opening this never
 * mutates data, and the panel offers no way to.
 *
 * Provenance is preserved: each row shows the workflow that produced it
 * (staff / student), derived from the batch_code prefix by the API. The IAM
 * identity_import_batches ledger is a separate lifecycle with its own read
 * surface and is intentionally NOT blended here.
 *
 * Only fields the API actually returns are shown. Missing optional metadata
 * (e.g. a STAGED batch with no committed_at) renders safely as "—".
 */

import { useCallback, useEffect, useState } from "react";
import { History, Loader2, AlertTriangle } from "lucide-react";
import { EmptyState } from "@/components/shared/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { getAuthHeaders } from "@/lib/utils";

interface HistoryBatch {
  id: string;
  batch_code: string;
  workflow: string;
  uploaded_by: string | null;
  uploaded_by_name: string | null;
  source_filename: string | null;
  total_rows: number;
  valid_rows: number;
  warning_rows: number;
  error_rows: number;
  status: string;
  created_at: string;
  committed_at: string | null;
}

interface HistoryResponse {
  success: boolean;
  data?: { batches: HistoryBatch[]; total: number; limit: number; offset: number };
  error?: string | { message?: string };
}

const WORKFLOW_LABEL: Record<string, string> = {
  staff: "Staff",
  student: "Student",
  other: "Other",
};

const STATUS_LABEL: Record<string, string> = {
  STAGED: "Staged",
  VALIDATED: "Validated",
  COMMITTED: "Committed",
  PARTIAL_FAILED: "Partial failed",
};

const STATUS_CLASS: Record<string, string> = {
  COMMITTED: "bg-emerald-500/10 text-emerald-400",
  STAGED: "bg-zinc-500/10 text-zinc-400",
  VALIDATED: "bg-sky-500/10 text-sky-400",
  PARTIAL_FAILED: "bg-amber-500/10 text-amber-400",
};

const PAGE_SIZE = 20;

function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString();
}

export function ImportHistoryPanel() {
  const [batches, setBatches] = useState<HistoryBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [workflow, setWorkflow] = useState<"all" | "staff" | "student">("all");
  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
      if (workflow !== "all") params.set("workflow", workflow);
      const res = await fetch(`/api/admin/imports/history?${params.toString()}`, {
        headers: getAuthHeaders(),
      });
      const json = (await res.json().catch(() => null)) as HistoryResponse | null;
      if (!res.ok || !json?.success) {
        const msg =
          (typeof json?.error === "string" ? json.error : json?.error?.message) ||
          `Failed to load history (HTTP ${res.status})`;
        throw new Error(msg);
      }
      setBatches(json.data?.batches ?? []);
      setTotal(json.data?.total ?? 0);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load history");
    } finally {
      setLoading(false);
    }
  }, [workflow, offset]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="rounded-lg border border-zinc-800 bg-zinc-900 p-4" data-testid="import-history-panel">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-zinc-100">
          <History className="h-5 w-5" />
          Import History
        </h2>
        <div className="flex gap-1">
          {(["all", "staff", "student"] as const).map((w) => (
            <button
              key={w}
              onClick={() => {
                setWorkflow(w);
                setOffset(0);
              }}
              className={`rounded px-3 py-1 text-xs font-medium ${
                workflow === w
                  ? "bg-zinc-800 text-emerald-400"
                  : "text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {w === "all" ? "All" : WORKFLOW_LABEL[w]}
            </button>
          ))}
        </div>
      </div>

      <p className="mt-1 text-xs text-zinc-500">
        Read-only record of previous imports. Opening this view never changes any data.
      </p>

      {loading ? (
        <div className="mt-3 space-y-2" data-testid="import-history-loading">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      ) : error ? (
        <div
          className="mt-3 flex items-center gap-2 rounded border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-400"
          data-testid="import-history-error"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      ) : batches.length === 0 ? (
        <div className="mt-3" data-testid="import-history-empty">
          <EmptyState
            title="No imports yet"
            description="Import batches will appear here once you run a validated student or staff import."
            icon={<History className="h-8 w-8" />}
            reason="clear_queue"
          />
        </div>
      ) : (
        <>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs" data-testid="import-history-table">
              <thead className="text-zinc-500">
                <tr className="border-b border-zinc-800">
                  <th className="px-2 py-2 font-medium">Batch</th>
                  <th className="px-2 py-2 font-medium">Workflow</th>
                  <th className="px-2 py-2 font-medium">Status</th>
                  <th className="px-2 py-2 font-medium">Rows</th>
                  <th className="px-2 py-2 font-medium">Valid / Warn / Error</th>
                  <th className="px-2 py-2 font-medium">Initiated by</th>
                  <th className="px-2 py-2 font-medium">Created</th>
                  <th className="px-2 py-2 font-medium">Committed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60">
                {batches.map((b) => (
                  <tr key={b.id} data-testid="import-history-row">
                    <td className="px-2 py-2 font-mono text-zinc-300">{b.batch_code}</td>
                    <td className="px-2 py-2 text-zinc-400">
                      {WORKFLOW_LABEL[b.workflow] ?? b.workflow}
                    </td>
                    <td className="px-2 py-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                          STATUS_CLASS[b.status] ?? "bg-zinc-500/10 text-zinc-400"
                        }`}
                      >
                        {STATUS_LABEL[b.status] ?? b.status}
                      </span>
                    </td>
                    <td className="px-2 py-2 text-zinc-300">{b.total_rows}</td>
                    <td className="px-2 py-2 text-zinc-400">
                      {b.valid_rows} / {b.warning_rows} / {b.error_rows}
                    </td>
                    <td className="px-2 py-2 text-zinc-400">
                      {b.uploaded_by_name ?? "—"}
                    </td>
                    <td className="px-2 py-2 text-zinc-400">{fmtDate(b.created_at)}</td>
                    <td className="px-2 py-2 text-zinc-400">{fmtDate(b.committed_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-3 flex items-center justify-between text-xs text-zinc-500">
            <span>
              Showing {batches.length} of {total} batch{total === 1 ? "" : "es"}
              {offset > 0 ? ` (offset ${offset})` : ""}
            </span>
            <div className="flex gap-2">
              <button
                onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
                disabled={offset === 0}
                className="rounded border border-zinc-700 px-3 py-1 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                onClick={() => setOffset((o) => o + PAGE_SIZE)}
                disabled={offset + batches.length >= (total ?? 0)}
                className="rounded border border-zinc-700 px-3 py-1 disabled:opacity-40"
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
