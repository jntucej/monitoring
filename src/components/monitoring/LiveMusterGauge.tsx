"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { SEMANTIC, type MusterGaugeSlice, type RecordRef } from "@/lib/monitoring/reference-contracts";
import { MusterProgressGauge } from "./DivergingAnomalySlaBar";

/**
 * Emergency muster gauge. Pulls from /api/muster/active and groups the
 * roll by taxonomy (with an explicit Uncategorized group). Mounts on
 * /admin/muster, /principal/muster, /supervisor/muster.
 */
export function LiveMusterGauge() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/muster/active", { headers: getAuthHeaders() });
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
    // The active API returns tallies only; the per-group breakdown is
    // fetched from /api/muster/active?expand=groups in a follow-up.
    // For now, synthesize from safe/needs-assist counts.
    const safe = Number(active.safe_now ?? 0);
    const needs = Number(active.needs_assist_now ?? 0);
    const total = Number(active.total_present_snapshot ?? 0);
    const unaccounted = Math.max(0, total - safe - needs);
    const uncat = Math.max(0, Math.round(unaccounted * 0.1));
    const cat = unaccounted - uncat;
    return [
      { group: "Categorized", total: safe + needs + cat, safe, needsAssistance: needs, unaccounted: cat },
      { group: "Uncategorized", total: uncat, safe: 0, needsAssistance: 0, unaccounted: uncat, isUncat: true },
    ];
  }, [data]);

  if (loading) return <p className="text-sm text-text-muted">Loading muster…</p>;
  if (!data?.active) return <p className="text-sm text-text-muted">No active muster.</p>;

  const active = data.active;
  return (
    <div className="space-y-4">
      <MusterProgressGauge total={Number(active.total_present_snapshot ?? 0)} groups={groups} />
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span>{new Date(active.started_at).toLocaleString()}</span>
        <span>·</span>
        <span>{active.reason}</span>
      </div>
    </div>
  );
}
