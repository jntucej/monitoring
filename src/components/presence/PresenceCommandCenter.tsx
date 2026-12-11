"use client";
import React, { useCallback, useEffect, useState } from "react";
import { DynamicTaxonomyFilterBar } from "@/components/presence/DynamicTaxonomyFilterBar";
import { UncategorizedSidePanel } from "@/components/presence/UncategorizedSidePanel";
import { PresenceOverviewRings } from "@/components/presence/infographics/PresenceOverviewRings";
import { HierarchicalPresenceBars } from "@/components/presence/infographics/HierarchicalPresenceBars";
import { StackablePresenceInspector } from "@/components/presence/infographics/StackablePresenceInspector";
import { getAuthHeaders } from "@/lib/utils";
import { useRouter } from "next/navigation";

interface TaxTree { tree: Record<string, any>; taxonomy_schema: Record<string, string[]>; uncategorized_summary?: { total: number }; }
interface PresenceListRow { person_id: string; presence_status: string; first_in_at: string | null; taxonomy: Record<string, string | null>; isCategorized: boolean; missingFields: string[]; }

/** Presence Command Center: taxonomy filter + rings + bars + uncategorized side-rail. */
export function PresenceCommandCenter() {
  const router = useRouter();
  const [treeData, setTreeData] = useState<TaxTree | null>(null);
  const [rows, setRows] = useState<PresenceListRow[]>([]);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inspect, setInspect] = useState<{ title: string; personId?: string } | null>(null);
  const [timeline, setTimeline] = useState<unknown>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams(filters).toString();
      const [tRes, lRes] = await Promise.all([
        fetch("/api/presence/taxonomy-tree", { headers: getAuthHeaders() }),
        fetch(`/api/presence/list?${qs}`, { headers: getAuthHeaders() }),
      ]);
      const tBody = await tRes.json().catch(() => ({}));
      const lBody = await lRes.json().catch(() => ({}));
      setTreeData(tBody?.data ?? tBody);
      setRows(Array.isArray((lBody?.data ?? lBody)?.rows) ? (lBody?.data ?? lBody).rows : []);
      setError(null);
    } catch (e) { setError(e instanceof Error ? e.message : "load failed"); }
    finally { setLoading(false); }
  }, [filters]);

  useEffect(() => { void load(); }, [load]);

  const openPerson = async (personId: string) => {
    setInspect({ title: personId, personId });
    try {
      const res = await fetch(`/api/presence/person/${encodeURIComponent(personId)}/timeline`, { headers: getAuthHeaders() });
      const body = await res.json().catch(() => ({}));
      setTimeline(body?.data ?? body);
    } catch { setTimeline(null); }
  };

  const tree = treeData?.tree ?? {};
  const rings = Object.entries(tree).map(([ct, node]: [string, any]) => {
    const flat = flatten(node);
    const present = sum(flat, "present"); const absent = sum(flat, "absent");
    return { candidateType: ct, label: ct, present, absent, href: `/admin/movements?role=${ct}` };
  });

  const barRows: Array<{ label: string; present: number; absent: number; key: string }> = [];
  const role = filters.role;
  if (role && tree[role]) {
    const fields = treeData?.taxonomy_schema?.[role] ?? [];
    // Second level = first hierarchy field values.
    const lvl1 = tree[role];
    for (const [label, node] of Object.entries(lvl1)) {
      const flat = flatten(node as any);
      barRows.push({ label, present: sum(flat, "present"), absent: sum(flat, "absent"), key: label });
    }
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="space-y-4">
        <section className="rounded-xl border border-border bg-bg-elevated p-4">
          <h2 className="mb-3 text-sm font-semibold">Presence — backend-derived taxonomy</h2>
          <DynamicTaxonomyFilterBar onChange={setFilters} />
        </section>
        {error && <div className="rounded-md border border-action-danger/40 bg-action-danger/10 p-3 text-sm">{error}</div>}
        <section className="rounded-xl border border-border bg-bg-elevated p-4">
          <h3 className="mb-3 text-sm font-semibold">Presence by role</h3>
          {loading ? <p className="text-sm text-text-muted">Loading…</p> : <PresenceOverviewRings rings={rings} />}
        </section>
        {barRows.length > 0 ? (
          <section className="rounded-xl border border-border bg-bg-elevated p-4">
            <h3 className="mb-3 text-sm font-semibold">Breakdown</h3>
            <HierarchicalPresenceBars rows={barRows} onSelect={(key, label) => { setInspect({ title: `${filters.role} · ${label}` }); router.push(`/admin/movements?role=${filters.role}&node=${encodeURIComponent(key)}`); }} />
          </section>
        ) : null}
        <section className="rounded-xl border border-border bg-bg-elevated p-4">
          <h3 className="mb-2 text-sm font-semibold">People{loading ? " — loading…" : ` (${rows.length})`}</h3>
          <ul className="divide-y divide-border">
            {rows.slice(0, 50).map((r) => (
              <li key={r.person_id}>
                <button type="button" onClick={() => void openPerson(r.person_id)} className="flex w-full flex-wrap items-center gap-2 py-2 text-left text-sm hover:bg-bg-elevated/60">
                  <span className={`rounded px-1.5 py-0.5 text-xs font-semibold ${r.presence_status === "PRESENT" ? "bg-emerald-500/20 text-emerald-400" : r.presence_status === "ABSENT" ? "bg-rose-500/20 text-rose-400" : "bg-amber-500/20 text-amber-400"}`}>{r.presence_status}</span>
                  <span className="font-mono text-xs">{r.person_id.slice(0, 8)}</span>
                  <span className="text-text-muted">{!r.isCategorized ? `Missing: ${r.missingFields.join(", ")}` : ""}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <div className="space-y-4">
        <UncategorizedSidePanel onCategorize={(id) => router.push(`/admin/movements?categorize=${encodeURIComponent(id)}`)} />
        <section className="rounded-xl border border-border bg-bg-elevated p-3 text-xs text-text-muted">
          Tree last synced {treeData ? "just now" : "—"} · uncategorized: {treeData?.uncategorized_summary?.total ?? rows.filter((r) => !r.isCategorized).length}
        </section>
      </div>
      <StackablePresenceInspector open={!!inspect} onClose={() => { setInspect(null); setTimeline(null); }} title={inspect?.title ?? ""}>
        {inspect?.personId ? (
          <pre className="overflow-x-auto rounded-md bg-bg-elevated p-3 text-xs">{timeline ? JSON.stringify(timeline, null, 2) : "Loading timeline…"}</pre>
        ) : (
          <p className="text-sm text-text-muted">Scoped view for {inspect?.title}. Select a person below to load their timeline.</p>
        )}
      </StackablePresenceInspector>
    </div>
  );
}

function flatten(node: any): Array<{ total: number; present: number; absent: number; on_pass: number; unmatched: number }> {
  if (!node || typeof node !== "object") return [];
  const out: any[] = [];
  const walk = (n: any) => {
    if (typeof n.total === "number") { out.push(n); return; }
    for (const v of Object.values(n)) if (v && typeof v === "object") walk(v);
  };
  walk(node);
  return out;
}
function sum(rows: Array<any>, k: string) { return rows.reduce((s, r) => s + (Number(r[k]) || 0), 0); }
