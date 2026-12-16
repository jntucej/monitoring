"use client";

import { useCallback, useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Plus, Pencil, Trash2, Search, RefreshCw, X, Check, Loader2, ShieldCheck } from "lucide-react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { errMsg } from "@/lib/err-msg";
import { getAuthHeaders } from "@/lib/utils";

export type CrudColumn = { key: string; label: string; width?: string };
export type CrudField = { key: string; label: string; type?: "text" | "number" | "select" | "checkbox"; options?: string[]; required?: boolean };
export type OverviewCard = { key: string; label: string; sub?: string; tone?: "good" | "bad" | "warn" | "neutral" };
export type CrudModuleConfig = {
  id: string;
  title: string;
  subtitle?: string;
  kind?: "list" | "overview";   // overview = rich aggregate cards (high-context), list = flat CRUD
  listUrl?: string;            // GET -> { items } or [ ... ]
  overviewUrl?: string;       // GET -> aggregate object (high-context cards)
  overviewCards?: OverviewCard[]; // which payload keys to surface as cards
  createUrl?: string;          // POST body
  patchUrl?: (id: string) => string; // PATCH /api/x/{id}
  deleteUrl?: (id: string) => string;
  columns?: CrudColumn[];
  fields?: CrudField[];
  idKey?: string;              // row id field (default "id")
  listItemsKey?: string;      // which payload key holds the array (default: items/rows/bare array)
  rowLabel?: (row: Record<string, unknown>) => string;
  /** Custom module: render an arbitrary React node instead of the CRUD/overview UI.
   *  When set, the component renders `render(cfg)` inside a bordered card and
   *  ignores all other fields. Use for composite modules (e.g. Role Hierarchy). */
  render?: (cfg: CrudModuleConfig) => ReactNode;
};

/**
 * CrudModule — a single, clean, responsive CRUD panel: live list + inline
 * create/edit form + delete. Reused for every pending sysadmin module so each
 * gets a best-quality manage UI without stacking whole old pages.
 */
export function CrudModule({ cfg }: { cfg: CrudModuleConfig }) {
  // Custom composite module: render the supplied React node in a card.
  // (Hooks live in CrudListPanel below; this wrapper only branches on
  //  cfg.render so hook order is stable — rules-of-hooks.)
  if (cfg.render) {
    return (
      <WidgetBoundary name={`crud-${cfg.id}`}>
        <div className="border border-zinc-200 dark:border-white/10 rounded-2xl bg-white dark:bg-zinc-900 p-4 space-y-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold leading-tight">{cfg.title}</h3>
              {cfg.subtitle && <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 truncate">{cfg.subtitle}</p>}
            </div>
          </div>
          {cfg.render(cfg)}
        </div>
      </WidgetBoundary>
    );
  }
  return <CrudListPanel cfg={cfg} />;
}

function CrudListPanel({ cfg }: { cfg: CrudModuleConfig }) {

  const idKey = cfg.idKey ?? "id";
  const labelOf = cfg.rowLabel ?? ((r: Record<string, unknown>) => String(r.name ?? r.title ?? r.code ?? r.label ?? r[idKey]));

  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [overview, setOverview] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [q, setQ] = useState("");

  const [editing, setEditing] = useState<Record<string, unknown> | null>(null);
  const [form, setForm] = useState<Record<string, unknown>>({});
  const [saving, setSaving] = useState(false);
  const [savingMsg, setSavingMsg] = useState<string | null>(null);

  const isOverview = cfg.kind === "overview";

  const load = useCallback(async () => {
    setLoading(true); setErr(null);
    try {
      const url = isOverview ? cfg.overviewUrl : cfg.listUrl;
      if (!url) return;
      const r = await fetch(url, { headers: getAuthHeaders(), credentials: "include", cache: "no-store" });
      if (!r.ok) {
        // Honest, calm messaging: 5xx = backend/source not ready; 4xx = access.
        if (r.status >= 500) throw new Error("data source not ready (backend error)");
        if (r.status === 404) throw new Error("not found");
        if (r.status === 401 || r.status === 403) throw new Error("access denied");
        throw new Error(`HTTP ${r.status}`);
      }
      const j = await r.json();
      const payload = j?.data ?? j;
      if (isOverview) {
        setOverview(payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {});
      } else {
        let arr: unknown = null;
        if (Array.isArray(payload)) arr = payload;
        else if (payload && typeof payload === "object") {
          arr = cfg.listItemsKey ? (payload as Record<string, unknown>)[cfg.listItemsKey]
            : ((payload as Record<string, unknown>).items ?? (payload as Record<string, unknown>).rows ?? null);
        }
        setRows(Array.isArray(arr) ? (arr as Record<string, unknown>[]) : []);
      }
    } catch (e) { setErr(errMsg(e)); }
    finally { setLoading(false); }
  }, [cfg.listUrl, cfg.overviewUrl, isOverview]);

  useEffect(() => { void load(); }, [load]);

  const fmtNum = (v: unknown) => (typeof v === "number" ? (Number.isInteger(v) ? String(v) : v.toFixed(1)) : "—");
  const cardValue = (o: Record<string, unknown>, k: string): string => {
    const v = o[k];
    if (v == null) return "—";
    if (typeof v === "boolean") return v ? "Yes" : "No";
    if (typeof v === "number") return fmtNum(v);
    if (Array.isArray(v)) return String(v.length);
    if (typeof v === "object") {
      const obj = v as Record<string, unknown>;
      // compact "total/active" style summary for {total, active} shapes
      if (typeof obj.total === "number" && typeof obj.active === "number") return `${obj.active}/${obj.total}`;
      if (typeof obj.total === "number") return String(obj.total);
      if (typeof obj.count === "number") return String(obj.count);
      // else list up to 3 scalar keys
      const scalars = Object.entries(obj).filter(([, x]) => x != null && !Array.isArray(x) && typeof x !== "object").slice(0, 3);
      return scalars.length ? scalars.map(([key, x]) => `${key}=${x}`).join(" · ") : JSON.stringify(v).slice(0, 60);
    }
    return String(v);
  };

  const filtered = q.trim() ? rows.filter((r) => labelOf(r).toLowerCase().includes(q.trim().toLowerCase())) : rows;

  const startCreate = () => {
    setSavingMsg(null);
    const blank: Record<string, unknown> = {};
    cfg.fields?.forEach((f) => { blank[f.key] = f.type === "checkbox" ? false : f.type === "number" ? 0 : ""; });
    setForm(blank); setEditing({});
  };
  const startEdit = (row: Record<string, unknown>) => {
    setSavingMsg(null);
    const draft: Record<string, unknown> = {};
    cfg.fields?.forEach((f) => { draft[f.key] = row[f.key] ?? (f.type === "checkbox" ? false : f.type === "number" ? 0 : ""); });
    setForm(draft); setEditing(row);
  };

  const save = async () => {
    setSaving(true); setSavingMsg(null);
    try {
      const body: Record<string, unknown> = { ...form };
      if (editing && editing[idKey] !== undefined && cfg.patchUrl) {
        const r = await fetch(cfg.patchUrl(String(editing[idKey])), {
          method: "PATCH", headers: { "Content-Type": "application/json", ...getAuthHeaders() },
          credentials: "include", body: JSON.stringify(body),
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        setSavingMsg("Saved");
      } else if (cfg.createUrl) {
        const r = await fetch(cfg.createUrl, {
          method: "POST", headers: { "Content-Type": "application/json", ...getAuthHeaders() },
          credentials: "include", body: JSON.stringify(body),
        });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        setSavingMsg("Created");
      }
      setEditing(null); setForm({});
      await load();
    } catch (e) { setSavingMsg(errMsg(e)); }
    finally { setSaving(false); }
  };

  const remove = async (row: Record<string, unknown>) => {
    if (!cfg.deleteUrl) return;
    if (!window.confirm(`Delete ${labelOf(row)}?`)) return;
    try {
      const r = await fetch(cfg.deleteUrl(String(row[idKey])), {
        method: "DELETE", headers: getAuthHeaders(), credentials: "include",
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      await load();
    } catch (e) { alert("Delete failed: " + errMsg(e)); }
  };

  // ---- Overview (high-context) render: aggregate cards + raw payload ----
  if (isOverview) {
    const cards = cfg.overviewCards ?? [];
    const o = overview ?? {};
    return (
      <WidgetBoundary name={`crud-${cfg.id}`}>
        <div className="border border-zinc-200 dark:border-white/10 rounded-2xl bg-white dark:bg-zinc-900 p-4 space-y-4">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="min-w-0 flex-1">
              <h3 className="text-sm font-semibold leading-tight">{cfg.title}</h3>
              {cfg.subtitle && <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400 truncate">{cfg.subtitle}</p>}
            </div>
            <button onClick={() => void load()} title="Reload" className="p-1.5 rounded-lg border border-zinc-200 dark:border-white/10 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/5">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
          {loading && <div className="py-6 text-center text-xs text-zinc-400">Loading…</div>}
          {!loading && err && (
            <div className={`text-xs ${err.includes("not ready") ? "text-zinc-500 dark:text-zinc-400" : "text-rose-600 dark:text-rose-400"}`}>
              {err.includes("not ready") ? "No data yet — source not seeded" : err}
            </div>
          )}
          {!loading && !err && (
            <>
              {cards.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                  {cards.map((c) => {
                    const v = cardValue(o, c.key);
                    const tone = c.tone ?? (v === "—" ? "neutral" : "neutral");
                    const toneCls = tone === "good" ? "text-emerald-600 dark:text-emerald-400" : tone === "bad" ? "text-rose-600 dark:text-rose-400" : tone === "warn" ? "text-amber-600 dark:text-amber-400" : "text-zinc-900 dark:text-zinc-100";
                    return (
                      <div key={c.key} className="rounded-xl border border-zinc-200 dark:border-white/10 bg-zinc-50 dark:bg-white/[0.03] p-3">
                        <div className="text-[10px] uppercase tracking-wide text-zinc-500 dark:text-zinc-400">{c.label}{c.sub ? <span className="normal-case text-zinc-400"> · {c.sub}</span> : null}</div>
                        <div className={`mt-1 text-lg font-bold tabular-nums ${toneCls}`}>{v}</div>
                      </div>
                    );
                  })}
                </div>
              )}
              {/* raw payload for the rest of the data */}
              <details className="rounded-lg border border-zinc-200 dark:border-white/10 overflow-hidden">
                <summary className="cursor-pointer px-3 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 bg-zinc-50 dark:bg-white/[0.03] select-none">Raw data (all fields)</summary>
                <pre className="p-3 text-[10px] leading-relaxed whitespace-pre-wrap break-words bg-white dark:bg-zinc-950 text-zinc-700 dark:text-zinc-300 overflow-auto max-h-72">{JSON.stringify(overview ?? {}, null, 2)}</pre>
              </details>
            </>
          )}
        </div>
      </WidgetBoundary>
    );
  }

  // ensure list modules have columns/fields
  if (!cfg.columns || !cfg.fields) return null;

  return (
    <WidgetBoundary name={`crud-${cfg.id}`}>
      <div className="rounded-xl border border-zinc-200 dark:border-white/10 bg-white dark:bg-white/[0.02] p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="min-w-0">
            <div className="text-sm font-bold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" style={{ color: "var(--accent)" }} /> {cfg.title}
            </div>
            {cfg.subtitle && <div className="text-[11px] text-zinc-500">{cfg.subtitle}</div>}
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <button onClick={() => void load()} title="Reload"
              className="p-1.5 rounded-lg border border-zinc-200 dark:border-white/10 text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/5">
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
            {cfg.createUrl && (
              <button onClick={startCreate}
                className="inline-flex items-center gap-1.5 px-2.5 min-h-[34px] rounded-lg text-[11px] font-semibold text-white"
                style={{ backgroundColor: "var(--accent)" }}>
                <Plus className="w-3.5 h-3.5" /> Add
              </button>
            )}
          </div>
        </div>

        {filtered.length > 1 && (
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter…"
              className="w-full pl-8 pr-2 min-h-[36px] rounded-lg border border-zinc-200 dark:border-white/10 bg-transparent text-xs" />
          </div>
        )}

        {editing !== null ? (
          <div className="rounded-lg border border-zinc-300 dark:border-white/15 p-3 space-y-2 bg-zinc-50 dark:bg-white/[0.03]">
            <div className="text-[11px] font-semibold">{editing[idKey] !== undefined ? "Edit" : "Create"} {cfg.title}</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {cfg.fields.map((f) => (
                <label key={f.key} className="text-[11px] text-zinc-600 dark:text-zinc-300 space-y-1">
                  <span>{f.label}{f.required && <span className="text-rose-500"> *</span>}</span>
                  {f.type === "select" ? (
                    <select value={String(form[f.key] ?? "")} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })}
                      className="w-full min-h-[36px] px-2 rounded-lg border border-zinc-300 dark:border-white/10 bg-transparent text-xs">
                      <option value="">—</option>
                      {(f.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  ) : f.type === "checkbox" ? (
                    <input type="checkbox" checked={Boolean(form[f.key])} onChange={(e) => setForm({ ...form, [f.key]: e.target.checked })}
                      className="h-4 w-4" />
                  ) : (
                    <input type={f.type ?? "text"} value={String(form[f.key] ?? "")}
                      onChange={(e) => setForm({ ...form, [f.key]: f.type === "number" ? Number(e.target.value) : e.target.value })}
                      className="w-full min-h-[36px] px-2 rounded-lg border border-zinc-300 dark:border-white/10 bg-transparent text-xs" />
                  )}
                </label>
              ))}
            </div>
            {savingMsg && <div className={`text-[11px] ${savingMsg === "Saved" || savingMsg === "Created" ? "text-emerald-500" : "text-rose-500"}`}>{savingMsg}</div>}
            <div className="flex gap-2">
              <button onClick={() => void save()} disabled={saving}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-lg text-[11px] font-semibold text-white disabled:opacity-50"
                style={{ backgroundColor: "var(--accent)" }}>
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />} Save
              </button>
              <button onClick={() => { setEditing(null); setForm({}); setSavingMsg(null); }}
                className="min-h-[34px] px-3 rounded-lg text-[11px] border border-zinc-300 dark:border-white/15 text-zinc-600 dark:text-zinc-300">
                <X className="w-3.5 h-3.5 inline" /> Cancel
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-1.5 max-h-[320px] overflow-y-auto">
            {err ? (
              <div className={`text-[11px] ${err.includes("not ready") ? "text-zinc-400" : "text-rose-500"}`}>{err.includes("not ready") ? "No data yet — source not seeded" : err}</div>
            ) : loading ? (
              <div className="h-12 animate-pulse rounded bg-zinc-100 dark:bg-white/5" />
            ) : filtered.length === 0 ? (
              <div className="text-[11px] text-zinc-400 py-4 text-center">No records</div>
            ) : (
              filtered.slice(0, 50).map((r) => (
                <div key={String(r[idKey] ?? Math.random())}
                  className="flex items-center gap-2 px-2.5 py-2 rounded-lg border border-zinc-100 dark:border-white/5 text-xs">
                  <span className="font-medium flex-1 truncate">{labelOf(r)}</span>
                  {cfg.patchUrl && (
                    <button onClick={() => startEdit(r)} title="Edit"
                      className="p-1 rounded-md text-zinc-400 hover:bg-zinc-100 dark:hover:bg-white/10">
                      <Pencil className="w-3 h-3" />
                    </button>
                  )}
                  {cfg.deleteUrl && (
                    <button onClick={() => void remove(r)} title="Delete"
                      className="p-1 rounded-md text-zinc-400 hover:text-rose-500 hover:bg-rose-500/10">
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </WidgetBoundary>
  );
}
