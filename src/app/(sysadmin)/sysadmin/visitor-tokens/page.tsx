"use client";

import { useCallback, useEffect, useState } from "react";
import { DrillDownNav } from "@/components/shared/DrillDownNav";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { PageHeader } from "@/components/admin/shared/PageHeader";
import {
  OPERATOR_CARD_CLASS,
  OPERATOR_PAGE_CLASS,
  OperatorAlert,
  OperatorCard,
  operatorButtonClass,
} from "@/components/operator/shared/OperatorUI";
import { useToast } from "@/components/ui/toast";
import { getAuthHeaders } from "@/lib/utils";
import { Loader2, Plus, RefreshCw, Save } from "lucide-react";

interface TokenPool {
  id: string;
  gateId: string;
  locationName: string | null;
  dailyLimit: number;
  issuedToday: number;
  availableToday: number;
  resetDate: string;
}

export default function VisitorTokensPage() {
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<Record<string, boolean>>({});
  const [pools, setPools] = useState<TokenPool[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/visitor-passes/tokens", {
        headers: await getAuthHeaders(),
      });
      if (!res.ok) throw new Error("Failed to load token pools");
      const data = await res.json();
      setPools(data.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load token pools");
      addToast({ title: "Error", message: err instanceof Error ? err.message : "Failed to load token pools", variant: "error" });
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => { load(); }, [load]);

  const saveLimit = async (pool: TokenPool, newLimit: number) => {
    if (newLimit < 1) return;
    setSaving({ ...saving, [pool.gateId]: true });
    try {
      const res = await fetch("/api/visitor-passes/tokens", {
        method: "POST",
        headers: { ...(await getAuthHeaders()), "Content-Type": "application/json" },
        body: JSON.stringify({ gateId: pool.gateId, dailyLimit: newLimit }),
      });
      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error?.message || "Failed to save limit");
      }
      const data = await res.json();
      setPools(pools.map((p) => (p.gateId === pool.gateId ? { ...data.data, availableToday: Math.max(0, data.data.dailyLimit - data.data.issuedToday) } : p)));
      addToast({ title: "Saved", message: `Token limit for ${pool.locationName || pool.gateId} set to ${newLimit}`, variant: "success" });
    } catch (err) {
      addToast({ title: "Error", message: err instanceof Error ? err.message : "Failed to save", variant: "error" });
    } finally {
      setSaving({ ...saving, [pool.gateId]: false });
    }
  };

  if (loading) {
    return (
      <div className={`${OPERATOR_PAGE_CLASS} flex items-center justify-center min-h-[400px]`}>
        <Loader2 size={32} className="animate-spin" />
      </div>
    );
  }

  return (
    <div className={OPERATOR_PAGE_CLASS}>
      <DrillDownNav links={[]} />
      <ContextSituationBar contextLabel="System Administration · Visitor Token Pools" />

      <PageHeader
        title="Visitor Pass Token Pools"
        subtitle="Set daily limits on how many visitor day passes each gate can issue. Only sysadmin can change these limits."
        actions={
          <button onClick={load} className={operatorButtonClass("ghost", "md")}>
            <RefreshCw size={16} /> Refresh
          </button>
        }
      />

      {error && <OperatorAlert tone="danger">{error}</OperatorAlert>}

      {pools.length === 0 ? (
        <OperatorCard className={OPERATOR_CARD_CLASS}>
          <div className="p-8 text-center text-text-muted">
            <Plus size={32} className="mx-auto mb-3 opacity-50" />
            <p>No token pools configured yet.</p>
            <p className="text-xs mt-2">Create a pool for each gate to cap daily visitor pass issuance.</p>
          </div>
        </OperatorCard>
      ) : (
        <OperatorCard className={OPERATOR_CARD_CLASS}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="text-left text-xs text-text-muted border-b">
                  <th className="pb-2">Gate</th>
                  <th className="pb-2 text-right">Daily Limit</th>
                  <th className="pb-2 text-right">Issued Today</th>
                  <th className="pb-2 text-right">Available Today</th>
                  <th className="pb-2 text-right">Utilization</th>
                  <th className="pb-2">Reset Date</th>
                  <th className="pb-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {pools.map((p) => {
                  const util = p.dailyLimit > 0 ? (p.issuedToday / p.dailyLimit) * 100 : 0;
                  return (
                    <tr key={p.id} className="border-b hover:bg-bg-elevated">
                      <td className="py-2">
                        <div className="font-medium">{p.locationName || p.gateId}</div>
                        <div className="text-xs text-text-muted">{p.gateId}</div>
                      </td>
                      <td className="py-2 text-right">
                        <input
                          type="number"
                          value={p.dailyLimit}
                          onChange={(e) => {
                            const v = parseInt(e.target.value, 10);
                            if (!isNaN(v)) {
                              setPools(pools.map((x) => (x.id === p.id ? { ...x, dailyLimit: v } : x)));
                            }
                          }}
                          min="1"
                          className="w-full h-8 rounded-lg border border-input bg-bg-input px-2 text-sm text-right focus:outline-none focus:ring-1 focus:ring-action-primary"
                        />
                      </td>
                      <td className="py-2 text-right">{p.issuedToday}</td>
                      <td className="py-2 text-right font-medium">{p.availableToday}</td>
                      <td className="py-2 text-right">
                        <div className="w-full bg-bg-elevated h-1.5 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full"
                            style={{
                              backgroundColor:
                                util > 90
                                  ? "hsl(var(--action-danger))"
                                  : util > 70
                                  ? "hsl(var(--action-primary))"
                                  : "hsl(var(--action-success))",
                              width: `${Math.min(100, util)}%`,
                            }}
                          ></div>
                        </div>
                        <span className="text-xs text-text-muted">{util.toFixed(0)}%</span>
                      </td>
                      <td className="py-2 text-xs text-text-muted">{p.resetDate}</td>
                      <td className="py-2 text-right">
                        <button
                          onClick={() => saveLimit(p, p.dailyLimit)}
                          disabled={saving[p.gateId]}
                          className={operatorButtonClass("primary", "sm")}
                        >
                          {saving[p.gateId] ? <Loader2 size={12} className="mr-1 animate-spin" /> : <Save size={14} className="mr-1" />}Save
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-text-muted">
            Changes are persisted immediately. A pool auto-resets its daily counter at midnight.
          </p>
        </OperatorCard>
      )}
    </div>
  );
}
