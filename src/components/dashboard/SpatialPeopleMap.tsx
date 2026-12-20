"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  EyeOff,
  RefreshCw,
  SlidersHorizontal,
  X,
  ZoomIn,
} from "lucide-react";
import { useApiResource } from "@/hooks/useApiResource";
import type {
  AreaAdapter,
  AreaId,
  KpiTone,
  OrgMapAreaOption,
  SpatialDeepLink,
  SpatialNode,
} from "@/lib/org-map-adapters";
import { SpatialCanvas } from "./spatial/SpatialCanvas";
import { SpatialInspector } from "./spatial/SpatialInspector";
import { SpatialSidebar } from "./spatial/SpatialSidebar";
import { DeepLinkToast, SubstituteModal, type DeepLinkPreview } from "./spatial/SpatialDialogs";
import type { LayoutMode } from "./spatial/spatial-layout";

const KPI_TONE_CLASS: Record<KpiTone, { badge: string; bar: string }> = {
  emerald: {
    badge: "bg-action-success/10 text-action-success border-action-success/25",
    bar: "bg-action-success",
  },
  amber: {
    badge: "bg-action-warning/10 text-action-warning border-action-warning/25",
    bar: "bg-action-warning",
  },
  indigo: {
    badge: "bg-action-info/10 text-action-info border-action-info/25",
    bar: "bg-action-info",
  },
  rose: {
    badge: "bg-action-danger/10 text-action-danger border-action-danger/25",
    bar: "bg-action-danger",
  },
  navy: {
    badge: "bg-surface-muted text-text-secondary border-border",
    bar: "bg-action-primary",
  },
};

export type { OrgMapAreaOption };

export interface SpatialPeopleMapWorkspaceProps {
  defaultArea?: AreaId;
  lockedArea?: boolean;
  enforceVpPrivacy?: boolean;
  compact?: boolean;
  /** Pre-fill the live search box + trigger the FLASH pulse ring on mount. */
  initialSearch?: string;
  /** Node id to select + FLASH-pulse on mount (roster deep-link). */
  initialFocusNodeId?: string;
}

interface OrgMapApiResponse {
  areaId: AreaId;
  role?: string;
  allowedAreas?: AreaId[];
  areas?: OrgMapAreaOption[];
  isSuperAdmin: boolean;
  vpPrivacyEnforced: boolean;
  adapter: AreaAdapter;
  source?: "live" | "empty";
}

export function SpatialPeopleMapWorkspace({
  defaultArea,
  lockedArea = false,
  enforceVpPrivacy = false,
  compact = false,
  initialSearch,
  initialFocusNodeId,
}: SpatialPeopleMapWorkspaceProps) {
  const router = useRouter();
  const [requestedAreaId, setRequestedAreaId] = useState<AreaId | null>(defaultArea ?? null);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>("constellation");
  const [clusterFilter, setClusterFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState(initialSearch ?? "");
  const [selectedNodeId, setSelectedNodeId] = useState(initialFocusNodeId ?? "");
  const [isClassZoomed, setIsClassZoomed] = useState(false);
  const [substituteMap, setSubstituteMap] = useState<Record<string, string>>({});
  const [isSubModalOpen, setIsSubModalOpen] = useState(false);
  const [vpPrivacyMode, setVpPrivacyMode] = useState(enforceVpPrivacy);
  const [revealUuids, setRevealUuids] = useState(false);
  const [mobileControlsOpen, setMobileControlsOpen] = useState(false);
  const [deepLinkPreview, setDeepLinkPreview] = useState<DeepLinkPreview | null>(null);

  const orgMapUrl = requestedAreaId
    ? `/api/org-map?area=${encodeURIComponent(requestedAreaId)}`
    : "/api/org-map";
  const liveRes = useApiResource<{ success: boolean; data: OrgMapApiResponse }>(orgMapUrl);
  const apiData = liveRes.data?.data;
  const adapter = apiData?.adapter ?? null;
  // Server-chosen area is authoritative when no area was requested explicitly.
  const activeAreaId: AreaId | null = requestedAreaId ?? apiData?.areaId ?? null;
  const serverIsSuperAdmin = Boolean(apiData?.isSuperAdmin);
  const vpPrivacyEnforced = Boolean(apiData?.vpPrivacyEnforced);

  useEffect(() => {
    setRequestedAreaId(defaultArea ?? null);
  }, [defaultArea]);

  useEffect(() => {
    if (initialSearch !== undefined) setSearchQuery(initialSearch);
  }, [initialSearch]);

  useEffect(() => {
    if (initialFocusNodeId) setSelectedNodeId(initialFocusNodeId);
  }, [initialFocusNodeId]);

  useEffect(() => {
    if (!adapter) return;
    const list = adapter.nodes;
    if (list.length === 0) {
      setSelectedNodeId("");
      return;
    }
    setSelectedNodeId((prev) => {
      if (initialFocusNodeId && list.some((node) => node.id === initialFocusNodeId)) {
        return initialFocusNodeId;
      }
      if (prev && list.some((node) => node.id === prev)) return prev;
      if (adapter.defaultSelectedId && list.some((node) => node.id === adapter.defaultSelectedId)) {
        return adapter.defaultSelectedId;
      }
      return list.find((node) => node.parentId === null)?.id ?? list[0].id;
    });
  }, [adapter, initialFocusNodeId]);

  useEffect(() => {
    // Keep the privacy boundary in sync with each loaded scope; manual toggles
    // in the current scope remain untouched because this only re-runs on new data.
    setVpPrivacyMode(vpPrivacyEnforced || enforceVpPrivacy);
  }, [vpPrivacyEnforced, enforceVpPrivacy, apiData?.areaId]);

  useEffect(() => {
    if (!serverIsSuperAdmin) setRevealUuids(false);
  }, [serverIsSuperAdmin]);

  useEffect(() => {
    if (!mobileControlsOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileControlsOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileControlsOpen]);

  const effectiveNodes = useMemo(() => {
    if (!adapter) return [];
    const base = adapter.nodes.map((node) => {
      const substitute = substituteMap[node.id];
      if (!substitute) return node;
      return {
        ...node,
        substituteAssigned: substitute,
        requiresSubstitute: false,
        statusText: `Covered by ${substitute}`,
        roleContexts: [...(node.roleContexts ?? []), `Substitute: ${substitute}`],
      };
    });
    if (
      adapter.zoomedStudents &&
      adapter.zoomedStudents.length > 0 &&
      isClassZoomed
    ) {
      return [...base, ...adapter.zoomedStudents];
    }
    return base;
  }, [adapter, isClassZoomed, substituteMap]);

  const selectedNode = useMemo(
    () => effectiveNodes.find((node) => node.id === selectedNodeId) || effectiveNodes[0] || null,
    [effectiveNodes, selectedNodeId],
  );

  const backendAreas = useMemo(() => {
    const requested: AreaId[] = apiData?.allowedAreas ?? [];
    const declared = apiData?.areas ?? [];
    const filtered =
      requested.length > 0 ? declared.filter((area) => requested.includes(area.id)) : declared;
    return filtered;
  }, [apiData]);

  const activeRosterRoute = useMemo(
    () =>
      activeAreaId
        ? backendAreas.find((area) => area.id === activeAreaId)?.rosterRoute ?? null
        : null,
    [backendAreas, activeAreaId],
  );

  const handleSelectArea = useCallback((areaKey: AreaId) => {
    setRequestedAreaId(areaKey);
    setClusterFilter("all");
    setSearchQuery("");
    setIsClassZoomed(false);
    setSubstituteMap({});
    setIsSubModalOpen(false);
    setSelectedNodeId("");
    setMobileControlsOpen(false);
  }, []);

  const handleTriggerAction = (link: SpatialDeepLink) => {
    if (link.switchArea) {
      handleSelectArea(link.switchArea);
      setDeepLinkPreview({
        title: `Switched scope → ${link.switchArea}`,
        route: link.route,
        detail: "Session context carried across scoped roster views.",
      });
      return;
    }
    if (link.type === "action_zoom") {
      if (!adapter?.zoomedStudents || adapter.zoomedStudents.length === 0) return;
      const nextZoomed = !isClassZoomed;
      setIsClassZoomed(nextZoomed);
      setDeepLinkPreview({
        title: nextZoomed
          ? `Expanded class roster (+${adapter.zoomedStudents.length} students)`
          : "Collapsed class roster",
        route: link.route,
        detail: nextZoomed
          ? "Student nodes were appended from the live roster payload."
          : "Returned to the aggregated unit view.",
      });
      return;
    }
    if (link.type === "action_substitute") {
      if (effectiveNodes.length > 1) setIsSubModalOpen(true);
      return;
    }

    setDeepLinkPreview({
      title: `Opening: ${link.label}`,
      route: link.route,
      detail: selectedNode
        ? `Record for ${selectedNode.code} opened from the live roster.`
        : "Deep link opened from the live roster.",
    });
    if (link.route && link.route.startsWith("/")) {
      router.push(link.route);
    }
  };

  const handleAssignSubstitute = (candidate: SpatialNode) => {
    if (!selectedNode) return;
    const targetId = selectedNode.id;
    const targetName = selectedNode.name;
    setSubstituteMap((prev) => ({ ...prev, [targetId]: candidate.name }));
    setIsSubModalOpen(false);
    setDeepLinkPreview({
      title: `Previewing substitute: ${candidate.name}`,
      route: "/api/org-map",
      detail: `Local preview only — ${targetName} is not persisted as covered until a substitute is saved through the duty roster.`,
    });
  };

  const retry = useCallback(() => {
    void liveRes.refresh();
  }, [liveRes]);

  if (!adapter || !activeAreaId || adapter.id !== activeAreaId) {
    if (liveRes.error) {
      return (
        <WorkspaceState
          compact={compact}
          title="Unable to load the roster"
          description={liveRes.error}
          error
          onRetry={retry}
        />
      );
    }
    return (
      <WorkspaceState
        compact={compact}
        title="Loading live roster…"
        description="Fetching active records for your scoped area."
      />
    );
  }

  if (effectiveNodes.length === 0) {
    return (
      <WorkspaceState
        compact={compact}
        title="No roster records in this scope"
        description="There are no active people mapped to this area yet."
        onRetry={retry}
      />
    );
  }

  const zoomedStudentsCount = adapter.zoomedStudents?.length ?? 0;
  const showAreaSwitcher = !lockedArea && backendAreas.length > 1;
  const showVpPrivacyToggle =
    Boolean(adapter.vpPrivacyBoundary) &&
    adapter.vpPrivacyBoundary?.areaId === activeAreaId;

  const sidebarProps = {
    adapter,
    areas: backendAreas,
    activeAreaId,
    lockedArea,
    nodes: effectiveNodes,
    clusterFilter,
    setClusterFilter,
    source: apiData?.source,
    revealUuids,
    setRevealUuids,
    serverIsSuperAdmin,
    onSelectArea: handleSelectArea,
  };

  return (
    <div
      className={
        compact
          ? "font-sans text-text-primary antialiased"
          : "min-h-dvh bg-canvas p-2 font-sans text-text-primary antialiased selection:bg-action-primary selection:text-white sm:p-4 lg:p-6"
      }
    >
      <div
        className={
          compact
            ? "flex flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-sm sm:rounded-3xl lg:min-h-[720px] lg:flex-row"
            : "mx-auto flex max-w-[1540px] flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-sm sm:rounded-3xl lg:min-h-[840px] lg:flex-row"
        }
      >
        {/* Desktop sidebar rail */}
        <aside className="hidden w-64 shrink-0 flex-col border-r border-border bg-surface-muted lg:flex xl:w-72">
          <SpatialSidebar {...sidebarProps} />
        </aside>

        {/* Main workspace */}
        <div className="flex min-w-0 flex-1 flex-col lg:overflow-hidden">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-3 py-3 sm:px-4 lg:px-6">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-text-primary sm:text-lg">
                  {adapter.title}
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-muted px-2.5 py-0.5 text-[11px] font-semibold text-text-secondary">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-action-success" />
                  Scope: {adapter.personaBadge}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-text-muted sm:text-xs">{adapter.subtitle}</p>
            </div>

            <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
              {zoomedStudentsCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const next = !isClassZoomed;
                    setIsClassZoomed(next);
                    if (next) {
                      const first = adapter.zoomedStudents?.[0];
                      if (first) setSelectedNodeId(first.id);
                    }
                  }}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-[11px] font-semibold transition-all sm:text-xs ${
                    isClassZoomed
                      ? "border-action-success bg-action-success text-white shadow-sm"
                      : "border-action-success/25 bg-action-success/10 text-action-success hover:bg-action-success/15"
                  }`}
                >
                  <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                  {isClassZoomed
                    ? "Collapse class roster"
                    : `Zoom into class roster (${zoomedStudentsCount})`}
                </button>
              )}

              {showVpPrivacyToggle && (
                <button
                  type="button"
                  onClick={() => setVpPrivacyMode((prev) => !prev)}
                  disabled={vpPrivacyEnforced}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 text-[11px] font-semibold transition-all disabled:cursor-default disabled:opacity-80 sm:text-xs ${
                    vpPrivacyMode
                      ? "border-action-warning bg-action-warning text-white shadow-sm"
                      : "border-action-warning/25 bg-action-warning/10 text-action-warning hover:bg-action-warning/15"
                  }`}
                >
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  {vpPrivacyMode
                    ? vpPrivacyEnforced
                      ? "VP privacy enforced"
                      : "VP privacy mode: ON (aggregate only)"
                    : "Simulate VP boundary"}
                </button>
              )}

              <div className="hidden min-h-11 items-center gap-1.5 rounded-lg border border-border bg-surface-muted px-3 font-mono text-[11px] text-text-secondary sm:flex">
                <span>/api/org-map?area={activeAreaId}</span>
              </div>

              <button
                type="button"
                onClick={() => setMobileControlsOpen(true)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-border bg-surface px-3 text-[11px] font-semibold text-text-secondary hover:bg-surface-muted lg:hidden"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                Controls
              </button>
            </div>
          </header>

          {/* Mobile area switcher from backend-provided areas */}
          {showAreaSwitcher && (
            <div className="flex items-center gap-1.5 overflow-x-auto border-b border-border bg-surface-muted px-3 py-1.5 sm:px-4 lg:hidden">
              {backendAreas.map((area) => {
                const isActive = area.id === activeAreaId;
                return (
                  <button
                    key={area.id}
                    type="button"
                    onClick={() => handleSelectArea(area.id)}
                    aria-pressed={isActive}
                    className={`inline-flex min-h-11 shrink-0 items-center rounded-full px-3 text-[11px] font-semibold transition-all ${
                      isActive
                        ? "bg-action-primary text-white shadow-sm"
                        : "border border-border bg-surface text-text-secondary hover:bg-canvas"
                    }`}
                  >
                    {area.label}
                  </button>
                );
              })}
            </div>
          )}

          <main className="flex flex-1 flex-col gap-3.5 p-3 sm:gap-4 sm:p-4 lg:overflow-hidden lg:p-5">
            {liveRes.error && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-action-danger/25 bg-action-danger/10 px-3 py-2 text-xs text-action-danger">
                <span>Refresh failed: {liveRes.error}</span>
                <button
                  type="button"
                  onClick={retry}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-action-danger/30 bg-surface px-2.5 font-semibold"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Retry
                </button>
              </div>
            )}

            {/* KPI summary strip */}
            <section className="grid shrink-0 grid-cols-2 gap-2.5 sm:gap-3.5 xl:grid-cols-4">
              {adapter.kpis.map((kpi, index) => {
                const tone = KPI_TONE_CLASS[kpi.tone] ?? KPI_TONE_CLASS.navy;
                return (
                  <div
                    key={`${kpi.label}-${index}`}
                    className="flex flex-col justify-between rounded-2xl border border-border bg-surface p-3 shadow-sm sm:p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] font-medium text-text-muted sm:text-xs">
                        {kpi.label}
                      </span>
                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${tone.badge}`}
                      >
                        {kpi.delta}
                      </span>
                    </div>
                    <div className="mb-2.5 mt-2 flex items-baseline justify-between gap-2 sm:mb-3">
                      <span className="text-lg font-bold tracking-tight text-text-primary sm:text-xl lg:text-2xl">
                        {kpi.value}
                      </span>
                      <span className="hidden truncate text-[11px] text-text-muted sm:inline">
                        {kpi.sub}
                      </span>
                    </div>
                    <div className={`h-1 w-14 rounded-full ${tone.bar}`} />
                  </div>
                );
              })}
            </section>

            {/* Canvas + inspector split */}
            <div className="flex flex-1 flex-col gap-3.5 sm:gap-4 lg:min-h-0 lg:flex-row lg:overflow-hidden">
              <SpatialPeopleMap
                adapter={adapter}
                nodes={effectiveNodes}
                layoutMode={layoutMode}
                setLayoutMode={setLayoutMode}
                clusterFilter={clusterFilter}
                setClusterFilter={setClusterFilter}
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
                selectedNodeId={selectedNode?.id ?? ""}
                setSelectedNodeId={setSelectedNodeId}
                vpPrivacyMode={vpPrivacyMode}
                isClassZoomed={isClassZoomed}
                focusPulseNodeId={initialFocusNodeId}
              />

              <aside className="flex w-full shrink-0 flex-col gap-3.5 lg:w-[320px] lg:overflow-y-auto xl:w-[340px]">
                <SpatialInspector
                  adapter={adapter}
                  nodes={effectiveNodes}
                  selectedNode={selectedNode}
                  activeAreaId={activeAreaId}
                  vpPrivacyMode={vpPrivacyMode}
                  revealUuids={revealUuids}
                  serverIsSuperAdmin={serverIsSuperAdmin}
                  rosterRoute={activeRosterRoute}
                  onSelectNode={setSelectedNodeId}
                  onTriggerAction={handleTriggerAction}
                />
              </aside>
            </div>
          </main>
        </div>

        {/* Mobile controls sheet */}
        {mobileControlsOpen && (
          <div className="fixed inset-0 z-50 flex flex-col justify-end lg:hidden">
            <button
              type="button"
              aria-label="Close map controls"
              onClick={() => setMobileControlsOpen(false)}
              className="absolute inset-0 bg-action-primary/40 backdrop-blur-sm"
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Map controls"
              className="relative flex max-h-[85dvh] flex-col overflow-hidden rounded-t-2xl border-t border-border bg-surface shadow-xl"
            >
              <div className="flex shrink-0 items-center justify-between border-b border-border px-4 py-3">
                <span className="text-sm font-bold text-text-primary">Map controls</span>
                <button
                  type="button"
                  onClick={() => setMobileControlsOpen(false)}
                  aria-label="Close map controls"
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto">
                <SpatialSidebar {...sidebarProps} />
              </div>
            </div>
          </div>
        )}

        <SubstituteModal
          open={isSubModalOpen}
          selectedNode={selectedNode}
          candidates={effectiveNodes}
          onClose={() => setIsSubModalOpen(false)}
          onAssign={handleAssignSubstitute}
        />
        <DeepLinkToast preview={deepLinkPreview} onDismiss={() => setDeepLinkPreview(null)} />
      </div>
    </div>
  );
}

/* ==========================================================================
 * REUSABLE <SpatialPeopleMap /> CANVAS
 * ========================================================================== */

export interface SpatialPeopleMapProps {
  adapter: AreaAdapter;
  nodes: SpatialNode[];
  layoutMode: LayoutMode;
  setLayoutMode: (mode: LayoutMode) => void;
  clusterFilter: string;
  setClusterFilter: (id: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  selectedNodeId: string;
  setSelectedNodeId: (id: string) => void;
  vpPrivacyMode: boolean;
  isClassZoomed: boolean;
  /** Node id to FLASH-pulse on arrival (roster "Spatial View" deep-link). */
  focusPulseNodeId?: string;
}

export function SpatialPeopleMap({
  adapter,
  nodes,
  layoutMode,
  setLayoutMode,
  clusterFilter,
  setClusterFilter,
  searchQuery,
  setSearchQuery,
  selectedNodeId,
  setSelectedNodeId,
  vpPrivacyMode,
  isClassZoomed,
  focusPulseNodeId,
}: SpatialPeopleMapProps) {
  void isClassZoomed;
  return (
    <SpatialCanvas
      adapter={adapter}
      nodes={nodes}
      layoutMode={layoutMode}
      setLayoutMode={setLayoutMode}
      clusterFilter={clusterFilter}
      setClusterFilter={setClusterFilter}
      searchQuery={searchQuery}
      setSearchQuery={setSearchQuery}
      selectedNodeId={selectedNodeId}
      setSelectedNodeId={setSelectedNodeId}
      vpPrivacyMode={vpPrivacyMode}
      focusPulseNodeId={focusPulseNodeId}
    />
  );
}

function WorkspaceState({
  compact,
  title,
  description,
  error,
  onRetry,
}: {
  compact: boolean;
  title: string;
  description?: string;
  error?: boolean;
  onRetry?: () => void;
}) {
  return (
    <div
      className={
        compact
          ? "font-sans text-text-primary antialiased"
          : "min-h-dvh bg-canvas p-2 font-sans text-text-primary antialiased sm:p-4 lg:p-6"
      }
    >
      <div
        role={error ? "alert" : "status"}
        className="mx-auto max-w-xl rounded-2xl border border-border bg-surface p-6 text-center shadow-sm"
      >
        <div
          className={`mx-auto flex h-11 w-11 items-center justify-center rounded-xl border ${
            error
              ? "border-action-danger/25 bg-action-danger/10 text-action-danger"
              : "border-border bg-surface-muted text-text-secondary"
          }`}
        >
          <RefreshCw className={`h-5 w-5 ${error ? "" : "animate-pulse"}`} aria-hidden="true" />
        </div>
        <h2 className="mt-3 text-sm font-bold text-text-primary">{title}</h2>
        {description && (
          <p className="mt-1 text-xs leading-relaxed text-text-muted">{description}</p>
        )}
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-lg bg-action-primary px-4 text-xs font-semibold text-white hover:bg-action-primary-hover"
          >
            Retry
          </button>
        )}
      </div>
    </div>
  );
}

export default SpatialPeopleMapWorkspace;
