"use client";
import { DrillDownNav } from "@/components/shared/DrillDownNav";

import { Suspense, useCallback } from "react";
import { WidgetBoundary } from "@/components/shared/WidgetBoundary";
import { PageLoading } from "@/components/shared/LoadingStates";

import { useAuthStore } from "@/stores/authStore";
import { getRoleTier } from "@/lib/alert-hierarchy";
import type { Role } from "@/lib/types";
import { useApiResource, clearCache } from "@/hooks/useApiResource";
import { usePolling } from "@/hooks/usePolling";
import Link from "next/link";
import {
  Package,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Inbox,
} from "lucide-react";
import { useEntityInspector, EntityInspectorPanel } from "@/components/shared/useEntityInspector";
import { stockItemInspection, type MessInventoryItem } from "@/components/approver/wardenConsoleModels";
import { ContextSituationBar } from "@/components/shared/ContextSituationBar";
import { LivePulseStrip } from "@/components/shared/LivePulseStrip";
import { SmartCrossLinkChip } from "@/components/shared/SmartCrossLinkChip";

interface InventoryItem {
  id: string;
  code: string;
  label: string;
  sortOrder: number;
  isPrimary: boolean;
  scheduledDays: number;
}

interface InventoryResponse {
  success: boolean;
  data: {
    items: InventoryItem[];
    primaryCount: number;
    total: number;
  };
}

function WidgetError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="surface-card bg-amber-500/10 p-3 text-sm text-action-warning flex flex-wrap items-center justify-between gap-2 min-w-0">
      <span className="flex items-center gap-2 min-w-0">
        <AlertTriangle className="w-4 h-4 shrink-0" />
        <span className="truncate">{message}</span>
      </span>
      <button
        type="button"
        onClick={onRetry}
        className="surface-card min-h-11 inline-flex items-center justify-center px-3 py-1 text-xs font-semibold hover:bg-amber-500/20 shrink-0"
      >
        Retry
      </button>
    </div>
  );
}

function MessInventoryStockInner() {
  const user = useAuthStore((s) => s.user);
  const role = (user?.role ?? "mess_incharge") as Role;
  const tier = getRoleTier(role);
  const { inspection, inspect, closeInspection } = useEntityInspector();

  const inspectItem = (item: MessInventoryItem) => {
    inspect(stockItemInspection(item));
  };

  const {
    data: inventory,
    loading,
    error,
    refresh,
  } = useApiResource<InventoryResponse>("/api/mess/inventory", { ttlMs: 30_000 });

  const refreshAll = useCallback(async () => {
    clearCache();
    await refresh();
  }, [refresh]);

  usePolling(refreshAll, { intervalMs: 30_000, enabled: !!user });

  const busy = loading && !inventory;
  const d = inventory?.data;
  const items = d?.items ?? [];

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 space-y-5 py-6 min-w-0">
      <Link
        href="/mess"
        className="inline-flex min-h-11 items-center gap-1 text-xs text-text-muted hover:text-text-secondary transition-colors"
      >
        Back to Mess Overview
      </Link>

      <div className="flex flex-wrap items-center gap-2">
        <SmartCrossLinkChip href="/mess/menu-management" label="Add or Edit Menu Items" count={d?.total} tone="info" />
        <SmartCrossLinkChip href="/mess/operational-requests" label="Operational Requests" tone="info" />
      </div>

      <LivePulseStrip
        items={[
          { id: "total", label: "Active Items", valueLabel: String(d?.total ?? 0), tone: "ok", benchmark: "Catalog items in rotation" },
          { id: "primary", label: "Primary Items", valueLabel: String(d?.primaryCount ?? 0), tone: "info", benchmark: "Core daily meal staples" },
        ]}
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between min-w-0">
        <div className="min-w-0">
          <p className="text-sm text-text-muted min-w-0">
            Signed in as <span className="font-medium capitalize text-text-secondary">{role.replace(/_/g, " ")}</span>
            {user?.name ? ` · ${user.name}` : ""}
          </p>
        </div>
      </div>

      <ContextSituationBar
        roleLabel="Mess In-Charge"
        purpose="Monitor kitchen commodity stock, track menu ingredient allocation, and report supply deficits"
        contextLabel={`Mess Stock & Provisions · ${d ? `${d.total} Items` : "Stock"}`}
        statusSummary={
          d
            ? `${d.total} items active (${d.primaryCount} primary menu items, ${items.reduce((s, i) => s + i.scheduledDays, 0)} scheduled day allocations).`
            : "Review kitchen stock levels, scheduled item allocations, and supply readiness."
        }
        why="Auditing ingredient stock levels prevents kitchen runouts during active meal hours and initiates timely restock requests."
        severity="info"
        primaryAction={{ label: "Operational Requests", href: "/mess/operational-requests" }}
        secondaryActions={[
          { label: "Menu Management", href: "/mess/menu-management" },
          { label: "Mess Overview", href: "/mess" },
        ]}
      />

      {error && (
        <WidgetError message={`Inventory unavailable: ${error}`} onRetry={() => void refreshAll()} />
      )}

      <WidgetBoundary title="Inventory and Stock">
        <div className="rounded-xl border border-border bg-bg-base overflow-hidden min-w-0">
          <div className="surface-card px-4 py-3 flex items-center gap-2 min-w-0">
            <Package className="w-4 h-4 text-action-success shrink-0" />
            <span className="text-sm font-semibold text-white truncate">Inventory &amp; Stock</span>
            <span className="ml-auto text-xs text-text-muted shrink-0">{d ? `${d.total} item(s)` : "—"}</span>
          </div>
          {busy ? (
            <div className="p-4 flex items-center gap-2 text-sm text-text-muted min-w-0">
              <Loader2 className="w-4 h-4 animate-spin motion-reduce:animate-none shrink-0" />
              Loading inventory…
            </div>
          ) : items.length > 0 ? (
            <div className="min-w-0">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 p-4 min-w-0">
                <div className="surface-card bg-bg-surface/40 p-3 min-w-0">
                  <p className="text-xs text-text-muted uppercase tracking-wide">Active Items</p>
                  <p className="mt-1 text-lg font-bold text-action-success">{d?.total}</p>
                </div>
                <div className="surface-card bg-bg-surface/40 p-3 min-w-0">
                  <p className="text-xs text-text-muted uppercase tracking-wide">Primary Items</p>
                  <p className="mt-1 text-lg font-bold text-action-warning">{d?.primaryCount}</p>
                </div>
                <div className="surface-card bg-bg-surface/40 p-3 min-w-0">
                  <p className="text-xs text-text-muted uppercase tracking-wide">Stock Levels</p>
                  <p className="mt-1 text-lg font-bold text-action-info">
                    {items.reduce((sum, i) => sum + i.scheduledDays, 0)}
                  </p>
                  <p className="text-xs text-text-muted">item-day allocations across active mess days</p>
                </div>
              </div>

              <div className="overflow-x-auto min-w-0">
                <table className="w-full text-sm min-w130">
                  <thead>
                    <tr className="border-b border-border text-text-muted text-xs uppercase tracking-wide">
                      <th className="text-left px-4 py-2.5">Item</th>
                      <th className="text-left px-4 py-2.5">Code</th>
                      <th className="text-left px-4 py-2.5">Type</th>
                      <th className="text-left px-4 py-2.5">Scheduled Days</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {items.map((item) => (
                      <tr key={item.id} className="hover:bg-bg-elevated/30 transition-colors cursor-pointer" onClick={() => inspectItem(item)}>
                        <td className="px-4 py-3 text-text-secondary font-medium min-w-0 truncate">{item.label}</td>
                        <td className="px-4 py-3 text-text-muted font-mono text-xs whitespace-nowrap">{item.code}</td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {item.isPrimary ? (
                            <span className="surface-card inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-amber-400/10 text-action-warning">
                              <CheckCircle2 className="size-3.5" /> Primary
                            </span>
                          ) : (
                            <span className="surface-card inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium bg-bg-elevated/20 text-text-muted">
                              Add-on
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-text-muted">
                          {item.scheduledDays > 0 ? (
                            <span className="text-action-success">{item.scheduledDays} day(s)</span>
                          ) : (
                            <span className="text-text-muted">Not scheduled</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="surface-card px-4 py-3 text-xs text-text-muted min-w-0">
                Stock state mirrors the active menu-item catalog. Use{" "}
                <Link href="/mess/operational-requests" className="text-action-success hover:underline">
                  Operational Requests
                </Link>{" "}
                to flag stock shortfalls to the caretaker / facilities authority.
              </div>
            </div>
          ) : (
            <div className="p-8 text-center">
              <Inbox className="w-6 h-6 text-text-muted mx-auto mb-2" />
              <p className="text-sm text-text-muted max-w-md mx-auto">
                No active inventory items. Items are published on mess days via the menu
                catalog — manage them from the{" "}
                <Link href="/mess/menu-management" className="text-action-success hover:underline">
                  Menu Management
                </Link>{" "}
                tab.
              </p>
            </div>
          )}
        </div>
      </WidgetBoundary>

      <EntityInspectorPanel inspection={inspection} onClose={closeInspection} />      <DrillDownNav links={ [
  { href: "/mess", label: "Home" },
  { href: "/mess/live", label: "Live" },
  { href: "/mess/menu-management", label: "Menu" },
  { href: "/mess/inventory-stock", label: "Inventory" },
  { href: "/mess/reviews", label: "Reviews" },
  { href: "/mess/special-events", label: "Special Events" },
] } />

    </div>
  );
}

export default function MessInventoryStockPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <MessInventoryStockInner />
    </Suspense>
  );
}
