"use client";

// CrudManager — generic, config-driven full-control (CRUD) panel.
// Replaces the generated read-only Content/Drawer stubs. One component powers
// webhooks, notifications, jobs, maintenance, integrations, settings, etc.
//
// Config describes the resource endpoint + fields; the component handles:
//   GET list · POST create · PATCH edit · DELETE · optional enable/disable toggle
// plus KPI infographics, search, responsive table, add/edit modal, toasts.

import { useEffect, useMemo, useState } from "react";
import { Plus, Search, Trash2, Pencil, RefreshCw, Power } from "lucide-react";
import { getAuthHeaders } from "@/lib/utils";
import { useUIStore } from "@/stores/uiStore";

export type FieldType = "text" | "email" | "number" | "select" | "textarea" | "password";

export interface CrudField {
  name: string;
  label: string;
  type?: FieldType;
  required?: boolean;
  options?: Array<{ value: string; label: string }>;
  placeholder?: string;
  /** Hide from the create/edit form (e.g. server-managed). */
  readOnly?: boolean;
}

export interface CrudColumn {
  key: string;
  label: string;
  /** Render as a colored status pill (value compared to these). */
  status?: boolean;
}

export interface CrudManagerProps {
  /** Base endpoint, e.g. "/api/admin/webhooks". GET/POST/PATCH/DELETE hit it. */
  resource: string;
  title: string;
  description?: string;
  fields: CrudField[];
  columns: CrudColumn[];
  /** Field used for the free-text search (defaults to first text field). */
  searchKeys?: string[];
  /** If set, rows get an enable/disable toggle bound to this boolean field. */
  toggleField?: string;
  /** Extra KPI: count rows where this field equals value. */
  kpi?: Array<{ label: string; field: string; equals?: string | boolean | null }>;
  /** Transform the GET payload into an array (default: data.items ?? data). */
  selectRows?: (data: unknown) => Record<string, unknown>[];
  /** Custom DELETE URL builder (for path-style ids like /integrations/[id]). */
  deleteUrl?: (id: string) => string;
  /** Custom PATCH URL builder (for path-style ids). Falls back to `resource`. */
  itemUrl?: (id: string) => string;
}

type Row = Record<string, unknown> & { id?: string };

const DEFAULT_SELECT = (data: unknown): Row[] => {
  if (Array.isArray(data)) return data as Row[];
  const d = data as { items?: Row[]; rows?: Row[] } | null;
  return d?.items ?? d?.rows ?? [];
};

export function CrudManager(props: CrudManagerProps) {
  const { resource, title, description, fields, columns, searchKeys, toggleField, kpi, selectRows, deleteUrl, itemUrl } = props;
  const addToast = useUIStore((s) => s.addToast);

  const [rows, setRows] = useState<Row[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Record<string, string>>({});

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(resource, { cache: "no-store", headers: getAuthHeaders() });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.success === false) throw new Error(json?.error?.message ?? `HTTP ${res.status}`);
      const list = selectRows ? selectRows(json?.data ?? json) : DEFAULT_SELECT(json?.data ?? json);
      setRows(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load");
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  // initial load
  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const searchField = searchKeys?.[0] ?? fields.find((f) => f.type !== "select")?.name ?? "name";
  const filtered = (rows ?? []).filter((r) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return String(r[searchField] ?? "").toLowerCase().includes(q) ||
      searchKeys?.some((k) => String(r[k] ?? "").toLowerCase().includes(q));
  });

  const blankForm = () => Object.fromEntries(fields.map((f) => [f.name, f.type === "select" ? f.options?.[0]?.value ?? "" : ""]));
  const openAdd = () => { setEditing(null); setForm(blankForm()); setShowForm(true); };
  const openEdit = (r: Row) => {
    setEditing(r);
    setForm(Object.fromEntries(fields.map((f) => [f.name, String(r[f.name] ?? (f.type === "select" ? f.options?.[0]?.value ?? "" : ""))])));
    setShowForm(true);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try {
      const isEdit = !!editing;
      const url = isEdit && itemUrl ? itemUrl(String(editing!.id)) : resource;
      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify(isEdit ? { id: editing!.id, ...form } : form),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.success === false) throw new Error(json?.error?.message ?? `HTTP ${res.status}`);
      addToast({ message: isEdit ? "Saved" : "Created", variant: "success" });
      setShowForm(false);
      await load();
    } catch (err) {
      addToast({ message: err instanceof Error ? err.message : "Save failed", variant: "error" });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (r: Row) => {
    if (!window.confirm(`Delete “${r[searchField] ?? r.id}”?`)) return;
    try {
      const res = await fetch(deleteUrl ? deleteUrl(String(r.id)) : itemUrl ? itemUrl(String(r.id)) : `${resource}?id=${encodeURIComponent(String(r.id))}`, { method: "DELETE", headers: getAuthHeaders() });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.success === false) throw new Error(json?.error?.message ?? `HTTP ${res.status}`);
      addToast({ message: "Deleted", variant: "success" });
      await load();
    } catch (err) {
      addToast({ message: err instanceof Error ? err.message : "Delete failed", variant: "error" });
    }
  };

  const toggle = async (r: Row) => {
    if (!toggleField) return;
    try {
      const res = await fetch(itemUrl ? itemUrl(String(r.id)) : resource, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...getAuthHeaders() },
        body: JSON.stringify({ id: r.id, [toggleField]: !r[toggleField] }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || json?.success === false) throw new Error(json?.error?.message ?? `HTTP ${res.status}`);
      addToast({ message: r[toggleField] ? "Disabled" : "Enabled", variant: "success" });
      await load();
    } catch (err) {
      addToast({ message: err instanceof Error ? err.message : "Toggle failed", variant: "error" });
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base sm:text-xl font-bold tracking-tight">{title}</h2>
          {description && <p className="text-xs text-zinc-500 mt-0.5">{description}</p>}
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => load()} className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl border border-zinc-500/25 text-xs hover:bg-zinc-500/10">
            <RefreshCw className="size-3.5" /> Refresh
          </button>
          <button type="button" onClick={openAdd} style={{ backgroundColor: "var(--accent)" }} className="inline-flex items-center gap-1.5 px-3 min-h-[40px] rounded-xl text-xs font-semibold text-white">
            <Plus className="size-3.5" /> Add
          </button>
        </div>
      </div>

      {kpi && kpi.length > 0 && rows && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {kpi.map((k) => {
            const val = rows.filter((r) => k.equals === undefined || r[k.field] === k.equals).length;
            return (
              <div key={k.label} className="surface-card p-3.5 flex flex-col gap-1 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg" style={{ borderLeft: "3px solid var(--action-primary)" }}>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-zinc-500">{k.label}</div>
                <div className="text-2xl font-bold tabular-nums text-white">{val}</div>
              </div>
            );
          })}
        </div>
      )}

      <div className="relative">
        <Search className="absolute left-2 top-1/2 -translate-y-1/2 size-4 text-zinc-500" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Search ${title.toLowerCase()}…`} className="surface-card w-full sm:w-72 pl-8 pr-3 py-2 bg-bg-elevated text-sm text-white rounded-lg" />
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-black/60 backdrop-blur-xs">
          <form onSubmit={submit} className="w-full max-w-lg p-5 rounded-2xl border border-white/15 bg-[#141418] space-y-3 max-h-[85vh] overflow-auto">
            <h3 className="text-sm font-bold font-mono">{editing ? "Edit" : "Add"} {title.toLowerCase()}</h3>
            {fields.filter((f) => !f.readOnly).map((f) => (
              <div key={f.name}>
                <label className="block text-xs font-medium mb-1 text-zinc-400">{f.label}{f.required ? " *" : ""}</label>
                {f.type === "select" ? (
                  <select value={form[f.name] ?? ""} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })} className="w-full px-3 min-h-[42px] rounded-xl border border-white/15 bg-white/[0.03] text-xs text-white">
                    {f.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                ) : f.type === "textarea" ? (
                  <textarea value={form[f.name] ?? ""} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })} placeholder={f.placeholder} rows={3} className="w-full px-3 py-2 rounded-xl border border-white/15 bg-white/[0.03] text-xs text-white" />
                ) : (
                  <input
                    required={f.required}
                    type={f.type === "number" ? "number" : f.type === "email" ? "email" : f.type === "password" ? "password" : "text"}
                    value={form[f.name] ?? ""}
                    onChange={(e) => setForm({ ...form, [f.name]: e.target.value })}
                    placeholder={f.placeholder}
                    className="w-full px-3 min-h-[42px] rounded-xl border border-white/15 bg-white/[0.03] text-xs text-white"
                  />
                )}
              </div>
            ))}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setShowForm(false)} className="px-3 min-h-[40px] rounded-xl border border-zinc-500/25 text-xs">Cancel</button>
              <button type="submit" disabled={busy} style={{ backgroundColor: "var(--accent)" }} className="px-4 min-h-[40px] rounded-xl text-xs font-semibold text-white disabled:opacity-50">{busy ? "Saving…" : "Save"}</button>
            </div>
          </form>
        </div>
      )}

      {loading ? (
        <p className="text-xs text-zinc-500 py-6">Loading…</p>
      ) : error ? (
        <p className="text-xs text-rose-400 py-4">{error}</p>
      ) : filtered.length === 0 ? (
        <p className="text-xs text-zinc-500 py-6">Nothing here yet. Click Add to create one.</p>
      ) : (
        <div className="surface-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] uppercase tracking-wide text-zinc-500 border-b border-white/10">
                {columns.map((c) => <th key={c.key} className="px-3 py-2">{c.label}</th>)}
                <th className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={String(r.id)} className="border-b border-white/5 hover:bg-zinc-500/5 transition-colors">
                  {columns.map((c) => (
                    <td key={c.key} className="px-3 py-2">
                      {c.status ? (
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${r[c.key] ? "bg-emerald-500/15 text-emerald-400" : "bg-zinc-500/15 text-zinc-400"}`}>{String(r[c.key] ?? "—")}</span>
                      ) : (
                        <span className="text-zinc-300">{String(r[c.key] ?? "—")}</span>
                      )}
                    </td>
                  ))}
                  <td className="px-3 py-2">
                    <div className="flex items-center justify-end gap-1">
                      {toggleField && (
                        <button type="button" onClick={() => toggle(r)} title="Toggle enabled" className="px-1.5 py-0.5 rounded-md border border-zinc-500/25 hover:bg-zinc-500/10"><Power className="size-3" /></button>
                      )}
                      <button type="button" onClick={() => openEdit(r)} className="px-1.5 py-0.5 rounded-md border border-zinc-500/25 hover:bg-zinc-500/10"><Pencil className="size-3" /></button>
                      <button type="button" onClick={() => remove(r)} className="px-1.5 py-0.5 rounded-md border border-rose-500/40 text-rose-500 hover:bg-rose-500/10"><Trash2 className="size-3" /></button>
                    </div>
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