"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";

/**
 * Emergency muster gauge. Pulls from /api/muster/active?expand=groups and
 * renders real per-group breakdown (Categorized / Uncategorized plus
 * taxonomy rollup) with the explicit Uncategorized slice.
 */
export function LiveMusterGauge() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/muster/active?expand=groups", { headers: getAuthHeaders() });
      const body = await res.json().catch(() => ({}));
      setData(body?.data ?? body);
    } catch {
      /* keep stale */
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const t = window.setInterval(load, 10_000);
    return () => window.clearInterval(t);
  }, [load]);

  const groups = useMemo(() => {
    const active = data?.active;
    if (!active) return [];
    const out: Array<{
      group: string; total: number; safe: number; needsAssistance: number; unaccounted: number; isUncat?: boolean;
    }> = [];
    for (const g of data.groups ?? []) {
      out.push({
        group: g.group_key,
        total: Number(g.total),
        safe: Number(g.safe),
        needsAssistance: Number(g.needs),
        unaccounted: Number(g.unaccounted),
        isUncat: g.group_key === "Uncategorized",
      });
    }
    for (const g of data.taxonomy_groups ?? []) {
      out.push({
        group: g.group_key,
        total: Number(g.total),
        safe: Number(g.safe),
        needsAssistance: Number(g.needs),
        unaccounted: Number(g.unaccounted),
      });
    }
    return out;
  }, [data]);

  const total = Number(data?.active?.total_present_snapshot ?? 0);
  const accounted = groups.reduce((s, g) => s + g.safe + g.needsAssistance, 0);
  const pct = total ? Math.round((accounted / total) * 100) : 0;
  const r = 44;
  const circ = 2 * Math.PI * r;

  if (loading) return <p className="text-sm text-text-muted">Loading muster…</p>;
  if (!data?.active) return <p className="text-sm text-text-muted">No active muster.</p>;

  const active = data.active;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <svg width="110" height="110" viewBox="0 0 110 110" role="img" aria-label={`${accounted}/${total} accounted`}>
          <circle cx="55" cy="55" r={r} fill="none" stroke="#e2e8f0" strokeWidth="8" />
          <circle
            cx="55" cy="55" r={r} fill="none"
            stroke={pct >= 100 ? "#10b981" : "#f59e0b"}
            strokeWidth="8"
            strokeDasharray={`${(pct / 100) * circ} ${circ}`}
            transform="rotate(-90 55 55)"
          />
          <text x="55" y="58" textAnchor="middle" fontSize="20" fontWeight="700" fill="currentColor">
            {accounted}/{total}
          </text>
        </svg>
        <div className="text-sm">
          <div className="font-semibold">Accounted · {pct}%</div>
          <div className="text-xs text-text-muted">
            {active.scope_type}{active.scope_ref ? ` · ${active.scope_ref}` : ""}
          </div>
        </div>
      </div>

      {groups.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {groups.map((g) => {
            const cls = g.isUncat
              ? "bg-amber-500/10 border-amber-500/30"
              : g.needsAssistance > 0
                ? "bg-rose-500/10 border-rose-500/30"
                : "bg-emerald-500/10 border-emerald-500/30";
            return (
              <div key={`${g.group}-${g.total}`} className={`rounded-md border p-2 ${cls}`}>
                <div className="flex items-baseline justify-between text-xs font-semibold">
                  <span>{g.group}</span>
                  <span className="font-mono tabular-nums text-text-muted">
                    {g.safe + g.needsAssistance}/{g.total}
                  </span>
                </div>
                <div className="mt-1 flex gap-2 text-[11px]">
                  <span className="text-emerald-400">Safe {g.safe}</span>
                  <span className="text-rose-400">Help {g.needsAssistance}</span>
                  <span className="text-slate-400">Unaccounted {g.unaccounted}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="text-xs text-text-muted">
        {new Date(active.started_at).toLocaleString()} · {active.reason}
      </div>
    </div>
  );
}
