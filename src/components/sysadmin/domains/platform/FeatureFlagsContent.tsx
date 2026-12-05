"use client";

// Feature flags — a control surface over rollout flags, not a dead list.
//
// Renders:
//   • KPI strip — enabled count, avg rollout %, pilot-only flags, coverage
//   • Rollout mix — per-flag percent bars (HorizontalPillBarList)
//   • Audience mix — donut of who each flag targets
//   • Flag table with inline toggle + rollout slider + audience select,
//     persisting via PATCH /api/admin/platform/feature-flags/[key]
//
// Data comes in already fetched by the mission view (FeatureFlagsData).

import { useMemo, useState } from "react";
import { ToggleLeft, Sliders, Target, ShieldAlert, Plus } from "lucide-react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { EmptyState } from "@/components/shared/EmptyState";
import { HorizontalPillBarList } from "@/components/sysadmin/kit/viz";
import type { VizStatus } from "@/components/sysadmin/kit/viz";
import { useApi } from "@/hooks/useApi";
import { useUIStore } from "@/stores/uiStore";
import { getAuthHeaders } from "@/lib/utils";
import type { FeatureFlagsData, FeatureFlagsEntity } from "@/components/sysadmin/domains/platform/types";

interface Props {
  data: FeatureFlagsData;
  onRowClick: (e: FeatureFlagsEntity) => void;
  onRefresh?: () => void;
}

interface Flag {
  id: string;
  key: string;
  label?: string;
  enabled?: boolean;
  percent?: number;
  audience?: string;
  updated_at?: string;
}

const STATUS_VAR: Record<string, string> = {
  ok: "var(--action-primary)",
  warn: "var(--action-warning)",
  error: "var(--action-danger)",
  info: "var(--action-info)",
  neutral: "var(--text-muted)",
};

function statusFor(f: Flag): VizStatus {
  if (!f.enabled) return "neutral";
  if ((f.percent ?? 0) === 0) return "warn";
  if ((f.percent ?? 0) < 100) return "info";
  return "ok";
}

export function FeatureFlagsContent({ data, onRowClick, onRefresh }: Props) {
  const api = useApi();
  const addToast = useUIStore((s) => s.addToast);
  const items = (data?.items ?? []) as unknown as Flag[];

  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const stats = useMemo(() => {
    const n = items.length;
    if (n === 0) return { total: 0, enabled: 0, avgRollout: 0, pilot: 0, full: 0 };
    const enabled = items.filter((f) => f.enabled).length;
    const avgRollout = Math.round(items.reduce((s, f) => s + (f.enabled ? f.percent ?? 0 : 0), 0) / n);
    const pilot = items.filter((f) => (f.audience ?? "all") === "pilot" || (f.audience ?? "all") === "canary").length;
    const full = items.filter((f) => f.enabled && (f.percent ?? 0) === 100).length;
    return { total: n, enabled, avgRollout, pilot, full };
  }, [items]);

  const rolloutBars = useMemo(
    () =>
      items.map((f) => ({
        label: f.label || f.key,
        value: f.enabled ? (f.percent ?? 0) : 0,
        valueLabel: f.enabled ? `${f.percent ?? 0}%` : "off",
        status: statusFor(f),
        unit: "pct" as const,
      })),
    [items],
  );

  const audienceMix = useMemo(() => {
    const m = new Map<string, number>();
    for (const f of items) m.set(f.audience || "all", (m.get(f.audience || "all") ?? 0) + 1);
    return Array.from(m.entries()).map(([audience, count]) => ({ audience, count }));
  }, [items]);

  async function patchFlag(key: string, patch: Partial<Flag>) {
    setBusy(key);
    setError(null);
    try {
      const res = await fetch(`/api/admin/platform/feature-flags/${encodeURIComponent(key)}`, {
        method: "PATCH",
        headers: api.getHeaders(),
        cache: "no-store",
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json?.error?.message || "Update failed");
      onRefresh?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Update failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <WidgetBoundary>
      <div className="flex items-center justify-between gap-3 mb-3">
        <p className="text-xs text-text-muted">Manage rollout flags — inline controls persist via PATCH.</p>
        <button
          type="button"
          onClick={async () => {
            const key = window.prompt("New flag key (e.g. new_feature_x)");
            if (!key?.trim()) return;
            const name = window.prompt("Display name") || key;
            try {
              const res = await fetch("/api/admin/platform/feature-flags", {
                method: "POST",
                headers: { "Content-Type": "application/json", ...getAuthHeaders() },
                body: JSON.stringify({ key: key.trim(), name: name.trim(), enabled: true }),
              });
              const json = await res.json().catch(() => ({}));
              if (!res.ok || json?.success === false) throw new Error(json?.error?.message ?? `HTTP ${res.status}`);
              addToast({ message: `Flag "${key}" created`, variant: "success" });
              onRefresh?.();
            } catch (err) {
              addToast({ message: err instanceof Error ? err.message : "Create failed", variant: "error" });
            }
          }}
          className="inline-flex items-center gap-1.5 px-3 min-h-[36px] rounded-lg text-xs font-semibold text-white"
          style={{ backgroundColor: "var(--accent)" }}
        >
          <Plus className="size-3.5" /> New flag
        </button>
      </div>

      {items.length === 0 ? (
        <EmptyState title="No feature flags" description="Create flags in system_settings or via the API; they will appear here." />
      ) : (
        <div className="space-y-5">
          {/* KPI strip */}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Kpi label="Flags" value={String(stats.total)} sub={`${stats.enabled} enabled`} icon={<Sliders className="h-4 w-4" />} accent={STATUS_VAR.info} />
            <Kpi label="Avg rollout" value={`${stats.avgRollout}%`} sub="across enabled flags" icon={<ToggleLeft className="h-4 w-4" />} accent={STATUS_VAR.ok} />
            <Kpi label="Full coverage" value={String(stats.full)} sub="at 100%" icon={<Target className="h-4 w-4" />} accent={STATUS_VAR.ok} />
            <Kpi label="Pilot / canary" value={String(stats.pilot)} sub="restricted audience" icon={<ShieldAlert className="h-4 w-4" />} accent={STATUS_VAR.warn} />
          </div>

          {error && (
            <div className="rounded-lg border border-action-danger/30 bg-action-danger/10 p-2.5 text-xs text-action-danger">{error}</div>
          )}

          {/* viz row */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="rounded-xl border border-border bg-bg-surface p-3">
              <h3 className="mb-2 text-[11px] font-medium uppercase tracking-wide text-text-muted">Rollout mix</h3>
              <HorizontalPillBarList items={rolloutBars} />
            </div>
            <div className="rounded-xl border border-border bg-bg-surface p-3">
              <h3 className="mb-2 text-[11px] font-medium uppercase tracking-wide text-text-muted">Audience mix</h3>
              <div className="flex flex-wrap gap-2">
                {audienceMix.map((a) => (
                  <span key={a.audience} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg-elevated px-2.5 py-1 text-xs">
                    <span className="h-2 w-2 rounded-full" style={{ background: a.audience === "pilot" || a.audience === "canary" ? STATUS_VAR.warn : STATUS_VAR.ok }} />
                    {a.audience}
                    <span className="tabular-nums text-text-muted">{a.count}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* flag table with inline controls */}
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-bg-elevated text-left text-[11px] uppercase tracking-wide text-text-muted">
                  <th className="px-3 py-2">Flag</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Rollout</th>
                  <th className="px-3 py-2">Audience</th>
                  <th className="px-3 py-2 text-right">Updated</th>
                </tr>
              </thead>
              <tbody>
                {items.map((f) => {
                  const disabled = busy === f.key;
                  return (
                    <tr key={f.key} className="border-b border-border/50 hover:bg-bg-elevated/40">
                      <td className="px-3 py-2.5">
                        <button type="button" onClick={() => onRowClick(f as unknown as FeatureFlagsEntity)} className="text-left hover:underline">
                          <div className="font-medium text-text-primary">{f.label || f.key}</div>
                          <div className="font-mono text-[11px] text-text-muted">{f.key}</div>
                        </button>
                      </td>
                      <td className="px-3 py-2.5">
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => patchFlag(f.key, { enabled: !f.enabled })}
                          className="relative h-5 w-9 rounded-full transition-colors disabled:opacity-50"
                          style={{ background: f.enabled ? STATUS_VAR.ok : "var(--border)" }}
                          aria-label={`toggle ${f.key}`}
                        >
                          <span
                            className="absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all"
                            style={{ left: f.enabled ? 18 : 2 }}
                          />
                        </button>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <input
                            type="range"
                            min={0}
                            max={100}
                            step={5}
                            value={f.enabled ? f.percent ?? 0 : 0}
                            disabled={!f.enabled || disabled}
                            onChange={(e) => patchFlag(f.key, { percent: Number(e.target.value) })}
                            className="h-1 w-24 cursor-pointer accent-[var(--action-primary)] disabled:opacity-40"
                          />
                          <span className="w-9 text-right text-xs tabular-nums text-text-muted">{f.enabled ? `${f.percent ?? 0}%` : "—"}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <select
                          value={f.audience || "all"}
                          disabled={disabled}
                          onChange={(e) => patchFlag(f.key, { audience: e.target.value })}
                          className="rounded border border-border bg-bg-elevated px-2 py-1 text-xs text-text-primary disabled:opacity-50"
                        >
                          {["all", "staff", "admin", "pilot", "canary"].map((a) => (
                            <option key={a} value={a}>{a}</option>
                          ))}
                        </select>
                      </td>
                      <td className="px-3 py-2.5 text-right text-xs text-text-muted">
                        {f.updated_at ? new Date(f.updated_at).toLocaleDateString() : "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </WidgetBoundary>
  );
}

function Kpi({ label, value, sub, icon, accent }: { label: string; value: string; sub?: string; icon: React.ReactNode; accent: string }) {
  return (
    <div className="rounded-xl border border-border bg-bg-surface p-3">
      <div className="flex items-center gap-2 text-xs text-text-muted">
        <span style={{ color: accent }}>{icon}</span>
        <span>{label}</span>
      </div>
      <div className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums" style={{ color: accent }}>{value}</div>
      {sub && <div className="mt-0.5 text-[11px] text-text-muted">{sub}</div>}
    </div>
  );
}
