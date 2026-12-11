"use client";
import { useEffect, useState } from "react";
import { getAuthHeaders } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { SEMANTIC, type AnomalyWatchRow } from "@/lib/monitoring/reference-contracts";
import { DivergingAnomalySlaBar } from "./DivergingAnomalySlaBar";

/**
 * Live anomaly watch strip. Pulls from /api/anomalies with status=OPEN and
 * aggregates by type to drive the diverging bar. Mounts on /admin/anomalies
 * and /principal/anomalies.
 */
export function LiveAnomalyWatch() {
  const [rows, setRows] = useState<AnomalyWatchRow[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/anomalies?status=OPEN&limit=200", { headers: getAuthHeaders() });
        const body = await res.json().catch(() => ({}));
        const data = body?.data ?? body;
        const list: Array<Record<string, unknown>> = Array.isArray(data?.rows) ? data.rows : [];
        if (!cancelled) {
          const byType = new Map<string, AnomalyWatchRow>();
          for (const r of list) {
            const t = String(r.anomaly_type);
            const cur = byType.get(t) ?? {
              anomalyType: t,
              openCount: 0,
              resolvedToday: 0,
              avgSlaMins: 0,
              ref: { entityType: "anomaly", entityId: t, tab: "queue", filters: { type: t } },
            };
            cur.openCount += 1;
            byType.set(t, cur);
          }
          setRows(Array.from(byType.values()));
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "load failed");
      }
    })();
    return () => { cancelled = true; };
  }, []);

  if (error) return <div className="text-xs text-action-danger">{error}</div>;
  if (rows.length === 0) return <p className="text-sm text-text-muted">No open anomalies. All clear.</p>;

  return (
    <div className="space-y-3">
      <DivergingAnomalySlaBar rows={rows} />
      <p className="text-xs text-text-muted">Click a row to filter /admin/anomalies by type.</p>
    </div>
  );
}
