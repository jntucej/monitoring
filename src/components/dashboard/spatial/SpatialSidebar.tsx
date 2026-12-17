"use client";

import React from "react";
import {
  Building2,
  ClipboardList,
  GraduationCap,
  Home,
  Shield,
} from "lucide-react";
import {
  HUES,
  type AreaAdapter,
  type AreaId,
  type OrgMapAreaOption,
  type SpatialNode,
} from "@/lib/org-map-adapters";

export interface SpatialSidebarProps {
  adapter: AreaAdapter;
  areas: OrgMapAreaOption[];
  activeAreaId: AreaId;
  lockedArea: boolean;
  nodes: SpatialNode[];
  clusterFilter: string;
  setClusterFilter: (id: string) => void;
  source?: "live" | "empty";
  revealUuids: boolean;
  setRevealUuids: (value: boolean) => void;
  serverIsSuperAdmin: boolean;
  onSelectArea: (id: AreaId) => void;
}

const AREA_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  building: Building2,
  graduation: GraduationCap,
  shield: Shield,
  home: Home,
  clipboard: ClipboardList,
};

export function SpatialSidebar({
  adapter,
  areas,
  activeAreaId,
  lockedArea,
  nodes,
  clusterFilter,
  setClusterFilter,
  source,
  revealUuids,
  setRevealUuids,
  serverIsSuperAdmin,
  onSelectArea,
}: SpatialSidebarProps) {
  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-4">
        {/* Brand header */}
        <div className="mb-5 flex items-center justify-between px-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-action-primary text-white shadow-sm">
              <Shield className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold tracking-tight text-text-primary">
                  Gate Monitor
                </span>
                <span className="rounded-md border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold text-text-secondary">
                  {source ?? "loading"}
                </span>
              </div>
              <p className="font-mono text-[10px] text-text-muted">Spatial roster map</p>
            </div>
          </div>
        </div>

        {/* Scoped area switcher (backend-provided areas) */}
        {!lockedArea && areas.length > 0 && (
          <div className="border-b border-border pb-3">
            <div className="mb-2 flex items-center justify-between px-2">
              <span className="text-[11px] font-medium text-text-muted">Scoped areas</span>
              <span className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-text-muted">
                {areas.length}
              </span>
            </div>
            <div className="space-y-1">
              {areas.map((area) => {
                const AreaIcon = AREA_ICONS[area.icon] ?? Building2;
                const isActive = area.id === activeAreaId;
                return (
                  <button
                    key={area.id}
                    type="button"
                    onClick={() => onSelectArea(area.id)}
                    aria-pressed={isActive}
                    className={`flex min-h-11 w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs transition-all ${
                      isActive
                        ? "border border-border bg-surface font-semibold text-text-primary shadow-sm"
                        : "border border-transparent font-medium text-text-secondary hover:bg-canvas"
                    }`}
                  >
                    <span
                      className={`shrink-0 rounded-lg p-1.5 ${
                        isActive
                          ? "bg-action-primary text-white"
                          : "border border-border bg-surface text-text-muted"
                      }`}
                    >
                      <AreaIcon className="h-3.5 w-3.5" />
                    </span>
                    <span className="truncate">{area.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Operational clusters */}
        <div className="p-3">
          <div className="mb-1.5 flex items-center justify-between px-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
              Role clusters
            </span>
            {clusterFilter !== "all" && (
              <button
                type="button"
                onClick={() => setClusterFilter("all")}
                className="min-h-9 px-1 text-[10px] font-semibold text-action-info hover:underline"
              >
                Show all
              </button>
            )}
          </div>

          <div className="space-y-0.5">
            {adapter.clusters.map((cluster) => {
              const hue = HUES[cluster.hue] || HUES.navy;
              const isSelected = clusterFilter === cluster.id;
              const count = nodes.filter((node) => node.clusterId === cluster.id).length;
              return (
                <button
                  key={cluster.id}
                  type="button"
                  onClick={() => setClusterFilter(isSelected ? "all" : cluster.id)}
                  aria-pressed={isSelected}
                  className={`flex min-h-11 w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs transition-colors ${
                    isSelected
                      ? "border border-border bg-surface font-semibold text-text-primary"
                      : "border border-transparent font-medium text-text-secondary hover:bg-canvas"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: hue.hex }}
                    />
                    <span className="truncate">{cluster.label}</span>
                  </span>
                  <span className="font-mono text-[11px] text-text-muted">{count}</span>
                </button>
              );
            })}
          </div>

          {/* Semantic hue legend (only hues present in backend clusters) */}
          <div className="mt-4 border-t border-border px-2 pt-3">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-text-muted">
              Role color key
            </div>
            <div className="grid grid-cols-2 gap-1.5 text-[10px] text-text-secondary">
              {adapter.clusters.map((cluster) => {
                const hue = HUES[cluster.hue] || HUES.navy;
                return (
                  <div key={cluster.id} className="flex items-center gap-1.5 truncate">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: hue.hex }}
                    />
                    <span className="truncate">{cluster.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom governance controls */}
      <div className="space-y-2.5 border-t border-border p-3 sm:p-4">
        <div className="rounded-2xl border border-border bg-surface p-2.5">
          <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
            <span className="truncate font-semibold text-text-secondary">
              {adapter.coverageLabel}
              {source === "live" ? (
                <span className="ml-1.5 rounded bg-action-success/10 px-1 py-0.5 text-[9px] font-bold text-action-success">
                  LIVE
                </span>
              ) : (
                <span className="ml-1.5 rounded bg-surface-muted px-1 py-0.5 text-[9px] font-bold text-text-muted">
                  EMPTY
                </span>
              )}
            </span>
            <span className="font-mono font-bold text-action-success">{adapter.coveragePct}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
            <div
              className="h-full rounded-full bg-action-success transition-all duration-500"
              style={{ width: `${Math.max(0, Math.min(100, adapter.coveragePct))}%` }}
            />
          </div>
        </div>

        {serverIsSuperAdmin && (
          <label className="flex min-h-11 cursor-pointer items-center justify-between gap-2 rounded-xl border border-border bg-surface px-2.5 py-2 transition-colors hover:border-border-strong">
            <div>
              <div className="text-[11px] font-semibold text-text-primary">
                Reveal internal UUIDs
              </div>
              <div className="text-[10px] text-text-muted">Super admin only</div>
            </div>
            <input
              type="checkbox"
              checked={revealUuids}
              onChange={(event) => setRevealUuids(event.target.checked)}
              className="h-4 w-4 cursor-pointer rounded accent-[color:var(--color-action-primary)]"
            />
          </label>
        )}
      </div>
    </div>
  );
}

export default SpatialSidebar;
