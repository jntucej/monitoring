"use client";
import React, { useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";

interface TaxonomyTreeResponse {
  taxonomy_schema: Record<string, string[]>;
  uncategorized_summary?: { total: number };
}

const STATUS_OPTIONS = ["ALL", "PRESENT", "ABSENT", "ON_PASS", "UNMATCHED_PUNCH"];

/** Cascading filters 100% from GET /api/presence/taxonomy-tree. */
export function DynamicTaxonomyFilterBar({ onChange }: { onChange?: (filters: Record<string, string>) => void }) {
  const [schema, setSchema] = useState<Record<string, string[]>>({});
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("ALL");
  const [levelValues, setLevelValues] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/presence/taxonomy-tree", { headers: getAuthHeaders() });
        const body = await res.json().catch(() => ({}));
        const data = body?.data ?? body as TaxonomyTreeResponse;
        if (!cancelled) setSchema(data?.taxonomy_schema ?? {});
      } catch { /* keep empty */ }
    })();
    return () => { cancelled = true; };
  }, []);

  const levels = role ? (schema[role] ?? []) : [];
  const emit = (r: string, s: string, lv: Record<string, string>) => {
    onChange?.({ role: r, presence_status: s, ...lv });
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <select value={status} onChange={(e) => { setStatus(e.target.value); emit(role, e.target.value, levelValues); }} className="rounded-md border border-border bg-bg-elevated px-2 py-1 text-sm" aria-label="Presence status">
        {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s === "ALL" ? "All presence" : s}</option>)}
      </select>
      <select value={role} onChange={(e) => { setRole(e.target.value); setLevelValues({}); emit(e.target.value, status, {}); }} className="rounded-md border border-border bg-bg-elevated px-2 py-1 text-sm" aria-label="Candidate type">
        <option value="">All roles</option>
        {Object.keys(schema).map((r) => <option key={r} value={r}>{r}</option>)}
      </select>
      {levels.map((field) => (
        <input key={field} placeholder={field} value={levelValues[field] ?? ""}
          onChange={(e) => { const v = { ...levelValues, [field]: e.target.value }; setLevelValues(v); emit(role, status, v); }}
          className="w-32 rounded-md border border-border bg-bg-elevated px-2 py-1 text-sm" aria-label={field} />
      ))}
      {(role || status !== "ALL") && (
        <button type="button" onClick={() => { setRole(""); setStatus("ALL"); setLevelValues({}); emit("", "ALL", {}); }} className="rounded-md border px-2 py-1 text-xs">Clear</button>
      )}
    </div>
  );
}
