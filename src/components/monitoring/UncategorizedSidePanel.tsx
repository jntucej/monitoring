"use client";
import { useCallback, useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";

interface UncatRow {
  person_id: string;
  presence_status: string;
  missing_taxonomy_fields: string[];
  last_punch_at: string | null;
  person_name?: string;
}

/** Right-rail docked panel listing uncategorized / unmapped people. */
export function UncategorizedSidePanel({ onCategorize }: { onCategorize?: (id: string) => void }) {
  const [rows, setRows] = useState<UncatRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/presence/uncategorized", { headers: getAuthHeaders() });
      const body = await res.json().catch(() => ({}));
      const data = body?.data ?? body;
      setRows(Array.isArray(data?.rows) ? data.rows : []);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "load failed");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <aside className="rounded-xl border border-border bg-bg-elevated p-4">
      <div className="mb-2 flex items-center gap-2">
        <span className="h-2 w-2 rounded-full bg-amber-500 animate-pulse" aria-hidden />
        <h3 className="text-sm font-semibold">Uncategorized / Unmapped</h3>
        <span className="ml-auto rounded-full bg-amber-500/20 px-2 py-0.5 text-xs font-semibold text-amber-400">
          {rows.length}
        </span>
      </div>
      {error && <div className="mb-2 text-xs text-action-danger">{error}</div>}
      {loading ? <p className="text-xs text-text-muted">Loading…</p> : null}
      {!loading && rows.length === 0 ? (
        <p className="text-xs text-text-muted">All people are categorized.</p>
      ) : null}
      <ul className="max-h-72 space-y-2 overflow-y-auto">
        {rows.map((r) => (
          <li key={r.person_id} className="rounded-md border border-border p-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-mono">{(r.person_name ?? r.person_id).slice(0, 12)}</span>
              <span className={
                r.presence_status === "PRESENT" ? "text-action-success font-semibold"
                : "text-text-muted"
              }>
                {r.presence_status}
              </span>
            </div>
            <div className="mt-1 text-text-muted">
              Missing: {r.missing_taxonomy_fields.length ? r.missing_taxonomy_fields.join(", ") : "—"}
            </div>
            {onCategorize && (
              <button type="button" onClick={() => onCategorize(r.person_id)} className="mt-1 rounded-md border px-2 py-0.5 text-xs">
                Categorize
              </button>
            )}
          </li>
        ))}
      </ul>
      <button type="button" onClick={() => void load()} className="mt-2 w-full rounded-md border px-2 py-1 text-xs">
        Refresh
      </button>
    </aside>
  );
}
