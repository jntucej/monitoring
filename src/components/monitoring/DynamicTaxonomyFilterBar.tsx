"use client";
import { useEffect, useMemo, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";

/** Cascading taxonomy filter bar. Derives roles/fields from /api/presence/taxonomy-tree. */
export function DynamicTaxonomyFilterBar({
  filters,
  onChange,
}: {
  filters: Record<string, string>;
  onChange: (f: Record<string, string>) => void;
}) {
  const [schema, setSchema] = useState<Record<string, string[]>>({});
  const [tree, setTree] = useState<Record<string, any>>({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/presence/taxonomy-tree", { headers: getAuthHeaders() });
        const body = await res.json().catch(() => ({}));
        const data = body?.data ?? body;
        if (!cancelled) {
          setSchema(data?.taxonomy_schema ?? {});
          setTree(data?.tree ?? {});
        }
      } catch {
        /* empty */
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const levels = useMemo(() => (filters.role ? schema[filters.role] ?? [] : []), [filters.role, schema]);

  const set = (key: string, value: string) => onChange({ ...filters, [key]: value });

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select
        value={filters.presence_status ?? "ALL"}
        onChange={(e) => set("presence_status", e.target.value)}
        className="rounded-md border border-border bg-bg-elevated px-2 py-1 text-sm"
        aria-label="Presence status"
      >
        <option value="ALL">All presence</option>
        {["PRESENT", "ABSENT", "ON_PASS", "UNMATCHED_PUNCH"].map((s) => (
          <option key={s} value={s}>{s}</option>
        ))}
      </select>
      <select
        value={filters.role ?? ""}
        onChange={(e) => onChange({ ...filters, role: e.target.value })}
        className="rounded-md border border-border bg-bg-elevated px-2 py-1 text-sm"
        aria-label="Candidate role"
      >
        <option value="">All roles</option>
        {Object.keys(schema).map((r) => (
          <option key={r} value={r}>{r}</option>
        ))}
      </select>
      {levels.map((field) => (
        <input
          key={field}
          value={filters[field] ?? ""}
          onChange={(e) => set(field, e.target.value)}
          placeholder={field}
          className="w-32 rounded-md border border-border bg-bg-elevated px-2 py-1 text-sm"
          aria-label={field}
        />
      ))}
      {(filters.role || filters.presence_status) && (
        <button type="button" onClick={() => onChange({})} className="rounded-md border px-2 py-1 text-xs">
          Clear
        </button>
      )}
    </div>
  );
}
