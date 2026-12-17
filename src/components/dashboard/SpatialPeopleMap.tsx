"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useApiResource } from "@/hooks/useApiResource";
import {
  HUES,
  type AreaAdapter,
  type AreaId,
  type HueKey,
  type KpiTone,
  type NodeStatus,
  type SpatialDeepLink,
  type SpatialNode,
} from "@/lib/org-map-adapters";
import { RosterViewInLink } from "@/components/shared/RosterSpatialToggle";

/** The tabular roster route each spatial area maps back to (spatial -> roster). */
const ROSTER_ROUTE_BY_AREA: Record<AreaId, string> = {
  institutional: "/principal/home",
  department: "/faculty/schedule",
  security: "/supervisor/team/shifts",
  hostel: "/hostel-manager/rooms",
  exam: "/oie/candidate-attendance",
};

const AREA_OPTIONS: Array<{ id: AreaId; label: string; icon: string }> = [
  { id: "institutional", label: "Institutional", icon: "building" },
  { id: "department", label: "Department", icon: "graduation" },
  { id: "security", label: "Security", icon: "shield" },
  { id: "hostel", label: "Hostel & Mess", icon: "home" },
  { id: "exam", label: "Examination", icon: "clipboard" },
];

const WEEKDAY_LABELS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

const SVG_W = 920;
const SVG_H = 600;
const MORPH_MS = 1150;
const INTRO_MS = 1150;
const FLASH_MS = 1600;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const NODE_STATUS_COLOR: Record<NodeStatus, string> = {
  online: "var(--color-action-success)",
  alert: "var(--color-action-danger)",
  delegated: "var(--color-action-warning)",
  leave: "var(--color-action-warning)",
  offline: "var(--color-border-strong)",
};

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

function treeRowY(tier: number, maxTier: number): number {
  if (maxTier <= 0) return SVG_H / 2 - 40;
  const top = 76;
  const bottom = SVG_H - 72;
  return top + (tier / maxTier) * (bottom - top);
}

const Icon = ({ name, className = "w-4 h-4" }: { name: string; className?: string }) => {
  const props: React.SVGProps<SVGSVGElement> = {
    className,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round",
    strokeLinejoin: "round",
  };

  switch (name) {
    case "orbit":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      );
    case "tree":
      return (
        <svg {...props}>
          <rect x="9" y="2" width="6" height="5" rx="1" />
          <rect x="2" y="17" width="6" height="5" rx="1" />
          <rect x="16" y="17" width="6" height="5" rx="1" />
          <path d="M12 7v5M5 17v-3a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v3" />
        </svg>
      );
    case "search":
      return (
        <svg {...props}>
          <circle cx="11" cy="11" r="8" />
          <path d="m21 21-4.3-4.3" />
        </svg>
      );
    case "shield":
      return (
        <svg {...props}>
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      );
    case "users":
      return (
        <svg {...props}>
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      );
    case "building":
      return (
        <svg {...props}>
          <rect x="4" y="2" width="16" height="20" rx="2" />
          <path d="M9 22v-4h6v4M8 6h.01M16 6h.01M12 6h.01M12 10h.01M12 14h.01M16 10h.01M16 14h.01M8 10h.01M8 14h.01" />
        </svg>
      );
    case "graduation":
      return (
        <svg {...props}>
          <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
          <path d="M6 12v5c3 3 9 3 12 0v-5" />
        </svg>
      );
    case "home":
      return (
        <svg {...props}>
          <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          <polyline points="9 22 9 12 15 12 15 22" />
        </svg>
      );
    case "clipboard":
      return (
        <svg {...props}>
          <rect x="8" y="2" width="8" height="4" rx="1" />
          <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
          <path d="M9 12h6M9 16h4" />
        </svg>
      );
    case "alert":
      return (
        <svg {...props}>
          <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
      );
    case "external":
      return (
        <svg {...props}>
          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
          <polyline points="15 3 21 3 21 9" />
          <line x1="10" y1="14" x2="21" y2="3" />
        </svg>
      );
    case "swap":
      return (
        <svg {...props}>
          <path d="m16 3 4 4-4 4" />
          <path d="M20 7H4" />
          <path d="m8 21-4-4 4-4" />
          <path d="M4 17h16" />
        </svg>
      );
    case "eyeOff":
      return (
        <svg {...props}>
          <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" />
          <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" />
          <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" />
          <line x1="2" y1="2" x2="22" y2="22" />
        </svg>
      );
    case "zoomIn":
      return (
        <svg {...props}>
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
          <line x1="11" y1="8" x2="11" y2="14" />
          <line x1="8" y1="11" x2="14" y2="11" />
        </svg>
      );
    case "x":
      return (
        <svg {...props}>
          <line x1="18" y1="6" x2="6" y2="18" />
          <line x1="6" y1="6" x2="18" y2="18" />
        </svg>
      );
    case "sparkles":
      return (
        <svg {...props}>
          <path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z" />
        </svg>
      );
    default:
      return null;
  }
};

export interface SpatialPeopleMapWorkspaceProps {
  defaultArea?: AreaId;
  lockedArea?: boolean;
  enforceVpPrivacy?: boolean;
  compact?: boolean;
  /** Pre-fill the live search box + trigger the FLASH_MS pulse ring on mount
   *  (used by the roster-page "Spatial View" deep-link to focus a person/team). */
  initialSearch?: string;
  /** Node id to select + FLASH-pulse on mount (roster deep-link). */
  initialFocusNodeId?: string;
}

interface OrgMapApiResponse {
  areaId: AreaId;
  role?: string;
  allowedAreas?: AreaId[];
  isSuperAdmin: boolean;
  vpPrivacyEnforced: boolean;
  adapter: AreaAdapter;
  source?: "live" | "empty" | "mock";
}

export function SpatialPeopleMapWorkspace({
  defaultArea = "institutional",
  lockedArea = false,
  enforceVpPrivacy = false,
  compact = false,
  initialSearch,
  initialFocusNodeId,
}: SpatialPeopleMapWorkspaceProps) {
  const router = useRouter();
  const [activeAreaId, setActiveAreaId] = useState<AreaId>(defaultArea);
  const [layoutMode, setLayoutMode] = useState<"constellation" | "tree">("constellation");
  const [clusterFilter, setClusterFilter] = useState("all");
  const [searchQuery, setSearchQuery] = useState(initialSearch ?? "");
  const [selectedNodeId, setSelectedNodeId] = useState(initialFocusNodeId ?? "");
  const [isClassZoomed, setIsClassZoomed] = useState(false);
  const [substituteMap, setSubstituteMap] = useState<Record<string, string>>({});
  const [isSubModalOpen, setIsSubModalOpen] = useState(false);
  const [vpPrivacyMode, setVpPrivacyMode] = useState(enforceVpPrivacy);
  const [revealUuids, setRevealUuids] = useState(false);
  const [deepLinkPreview, setDeepLinkPreview] = useState<{
    title: string;
    route: string;
    detail: string;
  } | null>(null);

  const liveRes = useApiResource<{ success: boolean; data: OrgMapApiResponse }>(
    `/api/org-map?area=${activeAreaId}`,
  );
  const apiData = liveRes.data?.data;
  const adapter = apiData?.adapter ?? null;
  const serverIsSuperAdmin = Boolean(apiData?.isSuperAdmin);
  const vpPrivacyEnforced = Boolean(apiData?.vpPrivacyEnforced);

  useEffect(() => {
    setActiveAreaId(defaultArea);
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
      if (initialFocusNodeId && list.some((n) => n.id === initialFocusNodeId)) {
        return initialFocusNodeId;
      }
      if (prev && list.some((n) => n.id === prev)) return prev;
      if (adapter.defaultSelectedId && list.some((n) => n.id === adapter.defaultSelectedId)) {
        return adapter.defaultSelectedId;
      }
      return list.find((n) => n.parentId === null)?.id ?? list[0].id;
    });
  }, [adapter, initialFocusNodeId]);

  useEffect(() => {
    if (vpPrivacyEnforced || enforceVpPrivacy) setVpPrivacyMode(true);
  }, [vpPrivacyEnforced, enforceVpPrivacy]);

  useEffect(() => {
    if (!serverIsSuperAdmin) setRevealUuids(false);
  }, [serverIsSuperAdmin]);

  const effectiveNodes = useMemo(() => {
    if (!adapter) return [];
    const base = adapter.nodes.map((n) => {
      const substitute = substituteMap[n.id];
      if (!substitute) return n;
      return {
        ...n,
        substituteAssigned: substitute,
        requiresSubstitute: false,
        statusText: `Covered by ${substitute}`,
        roleContexts: [...(n.roleContexts ?? []), `Substitute: ${substitute}`],
      };
    });
    if (
      activeAreaId === "department" &&
      isClassZoomed &&
      adapter.zoomedStudents &&
      adapter.zoomedStudents.length > 0
    ) {
      return [...base, ...adapter.zoomedStudents];
    }
    return base;
  }, [adapter, activeAreaId, isClassZoomed, substituteMap]);

  const selectedNode = useMemo(
    () => effectiveNodes.find((n) => n.id === selectedNodeId) || effectiveNodes[0],
    [effectiveNodes, selectedNodeId],
  );

  const handleSelectArea = useCallback((areaKey: AreaId) => {
    setActiveAreaId(areaKey);
    setClusterFilter("all");
    setSearchQuery("");
    setIsClassZoomed(false);
    setSubstituteMap({});
    setIsSubModalOpen(false);
    setVpPrivacyMode(false);
    setSelectedNodeId("");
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

  const retry = useCallback(() => {
    void liveRes.refresh();
  }, [liveRes]);

  if (liveRes.loading && !apiData) {
    return (
      <WorkspaceState
        compact={compact}
        title="Loading live roster…"
        description="Fetching active records for your scoped area."
      />
    );
  }

  if (liveRes.error && !apiData) {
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

  if (!adapter || effectiveNodes.length === 0) {
    return (
      <WorkspaceState
        compact={compact}
        title="No roster records in this scope"
        description="There are no active people mapped to this area yet."
        onRetry={retry}
      />
    );
  }

  const allowedAreas = (apiData?.allowedAreas ?? [activeAreaId]).filter((area) =>
    AREA_OPTIONS.some((option) => option.id === area),
  );
  const zoomedStudentsCount = adapter.zoomedStudents?.length ?? 0;

  return (
    <div
      className={
        compact
          ? "text-text-primary font-sans antialiased"
          : "min-h-dvh bg-canvas p-2 sm:p-4 lg:p-6 text-text-primary font-sans antialiased selection:bg-action-primary selection:text-white"
      }
    >
      <div
        className={
          compact
            ? "bg-surface rounded-2xl sm:rounded-3xl shadow-sm border border-border overflow-hidden flex flex-col lg:flex-row lg:min-h-[720px]"
            : "max-w-[1540px] mx-auto bg-surface rounded-2xl sm:rounded-3xl shadow-sm border border-border overflow-hidden flex flex-col lg:flex-row lg:min-h-[840px]"
        }
      >
        {/* ZONE 1: LEFT NAVIGATION RAIL */}
        <aside
          className={`${lockedArea ? "hidden lg:flex" : "flex"} w-full lg:w-64 bg-surface-muted border-b lg:border-b-0 lg:border-r border-border p-3 sm:p-4 flex-col justify-between shrink-0 z-20`}
        >
          <div className="overflow-y-auto">
            {/* Brand Header */}
            <div className="flex items-center justify-between px-2 mb-5">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-action-primary text-white flex items-center justify-center shadow-sm">
                  <Icon name="shield" className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-sm tracking-tight text-text-primary">
                      Gate Monitor
                    </span>
                    <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-md bg-surface text-text-secondary border border-border">
                      {apiData?.source ?? "unknown"}
                    </span>
                  </div>
                  <p className="text-[10px] text-text-muted font-mono">Spatial roster map</p>
                </div>
              </div>
            </div>

            {/* Scoped Area Switcher */}
            {!lockedArea && (
              <div className="pb-3 border-b border-border">
                <div className="flex items-center justify-between px-2 mb-2">
                  <span className="text-[11px] font-medium text-text-muted">Scoped areas</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-surface border border-border text-text-muted">
                    {allowedAreas.length}
                  </span>
                </div>
                <div className="space-y-1">
                  {allowedAreas.map((area) => {
                    const option = AREA_OPTIONS.find((item) => item.id === area)!;
                    const isActive = area === activeAreaId;
                    return (
                      <button
                        key={area}
                        onClick={() => handleSelectArea(area)}
                        aria-pressed={isActive}
                        className={`w-full min-h-11 text-left px-3 py-2 rounded-xl transition-all flex items-center gap-2.5 ${
                          isActive
                            ? "bg-surface text-text-primary shadow-sm border border-border font-semibold"
                            : "text-text-secondary hover:bg-canvas font-medium border border-transparent"
                        }`}
                      >
                        <span
                          className={`p-1.5 rounded-lg shrink-0 ${
                            isActive
                              ? "bg-action-primary text-white"
                              : "bg-surface text-text-muted border border-border"
                          }`}
                        >
                          <Icon name={option.icon} className="w-3.5 h-3.5" />
                        </span>
                        <span className="text-xs truncate">{option.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Operational Clusters */}
            <div className="p-3">
              <div className="flex items-center justify-between px-2 mb-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                  Role clusters
                </span>
                {clusterFilter !== "all" && (
                  <button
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
                  const count = effectiveNodes.filter((n) => n.clusterId === cluster.id).length;
                  return (
                    <button
                      key={cluster.id}
                      onClick={() => setClusterFilter(isSelected ? "all" : cluster.id)}
                      aria-pressed={isSelected}
                      className={`w-full min-h-11 flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                        isSelected
                          ? "bg-surface border border-border font-semibold text-text-primary"
                          : "font-medium text-text-secondary hover:bg-canvas border border-transparent"
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: hue.hex }}
                        />
                        <span className="truncate">{cluster.label}</span>
                      </span>
                      <span className="text-[11px] font-mono text-text-muted">{count}</span>
                    </button>
                  );
                })}
              </div>

              {/* Semantic Hue Legend */}
              <div className="mt-4 pt-3 border-t border-border px-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted mb-2">
                  Role color key
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-[10px] text-text-secondary">
                  {(Object.keys(HUES) as HueKey[])
                    .filter((key) => adapter.clusters.some((c) => c.hue === key))
                    .map((key) => (
                      <div key={key} className="flex items-center gap-1.5 truncate">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: HUES[key].hex }}
                        />
                        <span className="truncate">{HUES[key].label}</span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Governance Controls */}
          <div className="p-3 border-t border-border space-y-2.5">
            <div className="bg-surface p-2.5 rounded-2xl border border-border">
              <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
                <span className="font-semibold text-text-secondary truncate">
                  {adapter.coverageLabel}
                  {apiData?.source === "live" ? (
                    <span className="ml-1.5 text-[9px] font-bold text-action-success bg-action-success/10 px-1 py-0.5 rounded">
                      LIVE
                    </span>
                  ) : (
                    <span className="ml-1.5 text-[9px] font-bold text-text-muted bg-surface-muted px-1 py-0.5 rounded">
                      EMPTY
                    </span>
                  )}
                </span>
                <span className="font-mono font-bold text-action-success">
                  {adapter.coveragePct}%
                </span>
              </div>
              <div className="w-full h-1.5 bg-surface-muted rounded-full overflow-hidden">
                <div
                  className="h-full bg-action-success rounded-full transition-all duration-500"
                  style={{ width: `${adapter.coveragePct}%` }}
                />
              </div>
            </div>

            {serverIsSuperAdmin && (
              <label className="flex min-h-11 items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-surface border border-border cursor-pointer hover:border-border-strong transition-colors">
                <div>
                  <div className="text-[11px] font-semibold text-text-primary">
                    Reveal internal UUIDs
                  </div>
                  <div className="text-[10px] text-text-muted">Super admin only</div>
                </div>
                <input
                  type="checkbox"
                  checked={revealUuids}
                  onChange={(e) => setRevealUuids(e.target.checked)}
                  className="w-4 h-4 accent-[color:var(--color-action-primary)] rounded cursor-pointer"
                />
              </label>
            )}
          </div>
        </aside>

        {/* MAIN WORKSPACE */}
        <div className="flex-1 flex flex-col min-w-0 lg:overflow-hidden">
          {/* Top Context & Role Bar */}
          <header className="bg-surface border-b border-border px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base lg:text-lg font-bold tracking-tight text-text-primary">
                  {adapter.title}
                </h1>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-surface-muted text-text-secondary border border-border">
                  <span className="w-1.5 h-1.5 rounded-full bg-action-success animate-pulse" />
                  Scope: {adapter.personaBadge}
                </span>
              </div>
              <p className="text-xs text-text-muted mt-0.5">{adapter.subtitle}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeAreaId === "department" && zoomedStudentsCount > 0 && (
                <button
                  onClick={() => {
                    const next = !isClassZoomed;
                    setIsClassZoomed(next);
                    if (next) {
                      const first = adapter.zoomedStudents?.[0];
                      if (first) setSelectedNodeId(first.id);
                    }
                  }}
                  className={`inline-flex min-h-11 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold border transition-all ${
                    isClassZoomed
                      ? "bg-action-success text-white border-action-success shadow-sm"
                      : "bg-action-success/10 text-action-success border-action-success/25 hover:bg-action-success/15"
                  }`}
                >
                  <Icon name="zoomIn" className="w-3.5 h-3.5" />
                  {isClassZoomed
                    ? "Collapse class roster"
                    : `Zoom into class roster (${zoomedStudentsCount})`}
                </button>
              )}

              {activeAreaId === "hostel" && (
                <button
                  onClick={() => setVpPrivacyMode((prev) => !prev)}
                  disabled={vpPrivacyEnforced}
                  className={`inline-flex min-h-11 items-center gap-1.5 px-3 rounded-lg text-xs font-semibold border transition-all disabled:opacity-80 disabled:cursor-default ${
                    vpPrivacyMode
                      ? "bg-action-warning text-white border-action-warning shadow-sm"
                      : "bg-action-warning/10 text-action-warning border-action-warning/25 hover:bg-action-warning/15"
                  }`}
                >
                  <Icon name="eyeOff" className="w-3.5 h-3.5" />
                  {vpPrivacyMode
                    ? vpPrivacyEnforced
                      ? "VP privacy enforced"
                      : "VP privacy mode: ON (aggregate only)"
                    : "Simulate VP boundary"}
                </button>
              )}

              <div className="hidden sm:flex min-h-11 items-center gap-1.5 px-3 rounded-lg bg-surface-muted border border-border text-[11px] font-mono text-text-secondary">
                <span>/api/org-map?area={activeAreaId}</span>
              </div>
            </div>
          </header>

          {/* Scrollable Inner Workspace */}
          <main className="flex-1 p-4 lg:p-5 flex flex-col gap-4 lg:overflow-hidden">
            {liveRes.error && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-action-danger/25 bg-action-danger/10 px-3 py-2 text-xs text-action-danger">
                <span>Refresh failed: {liveRes.error}</span>
                <button
                  onClick={retry}
                  className="inline-flex min-h-9 items-center px-2.5 rounded-lg border border-action-danger/30 bg-surface font-semibold"
                >
                  Retry
                </button>
              </div>
            )}

            {/* ZONE 2: MACRO — TOP KPI SUMMARY STRIP */}
            <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5 shrink-0">
              {adapter.kpis.map((kpi, idx) => {
                const tone = KPI_TONE_CLASS[kpi.tone] ?? KPI_TONE_CLASS.navy;
                return (
                  <div
                    key={idx}
                    className="bg-surface rounded-2xl border border-border p-4 shadow-sm flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium text-text-muted truncate">
                        {kpi.label}
                      </span>
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border shrink-0 ${tone.badge}`}
                      >
                        {kpi.delta}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2 mt-2 mb-3">
                      <span className="text-xl lg:text-2xl font-bold tracking-tight text-text-primary">
                        {kpi.value}
                      </span>
                      <span className="text-[11px] text-text-muted truncate">{kpi.sub}</span>
                    </div>
                    <div className={`h-1 w-14 rounded-full ${tone.bar}`} />
                  </div>
                );
              })}
            </section>

            {/* LOWER SPLIT: MESO (SPATIAL CANVAS) + MICRO (RIGHT INSPECTOR) */}
            <div className="flex-1 flex flex-col lg:flex-row gap-4 min-h-[540px] lg:min-h-0 lg:overflow-hidden">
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

              {/* MICRO: RIGHT CONTEXTUAL INSPECTOR */}
              <aside className="w-full lg:w-[340px] flex flex-col gap-3.5 shrink-0 lg:overflow-y-auto">
                <div className="bg-surface rounded-2xl border border-border p-4 shadow-sm">
                  {!selectedNode ? (
                    <p className="text-xs text-text-muted">Select a node to inspect its details.</p>
                  ) : vpPrivacyMode &&
                    activeAreaId === "hostel" &&
                    selectedNode.tier >= 2 ? (
                    <div className="py-4 text-center space-y-2">
                      <div className="w-10 h-10 rounded-full bg-action-warning/10 border border-action-warning/25 text-action-warning flex items-center justify-center mx-auto">
                        <Icon name="eyeOff" className="w-5 h-5" />
                      </div>
                      <div className="text-xs font-bold text-text-primary">
                        VP privacy boundary active
                      </div>
                      <p className="text-[11px] text-text-muted leading-relaxed">
                        Individual records are masked for{" "}
                        <code className="font-mono text-text-secondary">vice_principal</code>.
                        Showing aggregate unit information only:
                      </p>
                      <div className="p-2.5 rounded-lg bg-surface-muted border border-border text-xs font-semibold text-text-primary">
                        {selectedNode.aggregateSummary || "Aggregate unit metrics only"}
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className="w-11 h-11 rounded-full flex items-center justify-center text-sm font-bold text-white shrink-0 ring-2 ring-offset-2"
                            style={{
                              backgroundColor: getClusterHue(adapter, selectedNode.clusterId).hex,
                              ["--tw-ring-color" as string]: getClusterHue(
                                adapter,
                                selectedNode.clusterId,
                              ).hex,
                            }}
                          >
                            {selectedNode.initials}
                          </div>
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-text-primary truncate">
                              {selectedNode.name}
                            </h3>
                            <p className="text-xs text-text-muted truncate">{selectedNode.role}</p>
                          </div>
                        </div>
                        <StatusBadge status={selectedNode.status} />
                      </div>

                      {selectedNode.roleContexts && selectedNode.roleContexts.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-3">
                          {selectedNode.roleContexts.map((ctx, i) => (
                            <span
                              key={i}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-medium bg-surface-muted text-text-secondary border border-border"
                            >
                              <Icon name="sparkles" className="w-2.5 h-2.5" />
                              {ctx}
                            </span>
                          ))}
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2.5 mt-3.5 pt-3.5 border-t border-border text-xs">
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                            Employee / Roll Code
                          </div>
                          <div className="font-mono font-semibold text-text-primary mt-0.5">
                            {selectedNode.code}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                            Operational Scope
                          </div>
                          <div
                            className="font-medium text-text-secondary mt-0.5 truncate"
                            title={selectedNode.scope}
                          >
                            {selectedNode.scope}
                          </div>
                        </div>
                        <div className="col-span-2">
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-text-muted">
                            Live Presence Signal
                          </div>
                          <div className="font-medium text-text-primary mt-0.5">
                            {selectedNode.statusText}
                          </div>
                        </div>

                        {revealUuids && serverIsSuperAdmin && (
                          <div className="col-span-2 p-2 rounded-lg bg-action-primary text-white font-mono text-[10px] flex items-center justify-between gap-2">
                            <span className="opacity-75">internal_uuid:</span>
                            <span className="truncate">{selectedNode.uuid ?? "Not provided"}</span>
                          </div>
                        )}
                      </div>

                      <div className="mt-3.5 pt-3 border-t border-border">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted mb-1.5">
                          Today&apos;s duty slots
                        </div>
                        {selectedNode.todaySchedule.length === 0 ? (
                          <p className="text-[11px] text-text-muted">
                            No duty shifts scheduled today.
                          </p>
                        ) : (
                          <div className="space-y-1.5">
                            {selectedNode.todaySchedule.map((slot, idx) => (
                              <div
                                key={idx}
                                className="px-2.5 py-1.5 rounded-lg bg-surface-muted border border-border text-[11px] font-medium text-text-secondary flex items-center gap-2"
                              >
                                <span className="w-1.5 h-1.5 rounded-full bg-action-info shrink-0" />
                                <span className="truncate">{slot}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-3.5 pt-3 border-t border-border">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                            Weekly duty roster
                          </span>
                          <span className="text-[10px] font-mono text-text-muted">
                            Mon – Sun
                          </span>
                        </div>
                        <div className="grid grid-cols-7 gap-1">
                          {WEEKDAY_LABELS.map((day, idx) => {
                            const val = selectedNode.weekRoster[idx] || "—";
                            const isAlert = ["Leave", "A", "Handover", "Pass"].includes(val);
                            const isNeutral = val === "—" || val === "";
                            return (
                              <div
                                key={day}
                                className="p-1 rounded-lg border border-border bg-surface-muted text-center"
                              >
                                <div className="text-[9px] font-semibold text-text-muted">
                                  {day}
                                </div>
                                <div
                                  className={`mt-1 text-[9px] font-mono font-bold px-0.5 py-0.5 rounded truncate ${
                                    isNeutral
                                      ? "bg-surface text-text-muted"
                                      : isAlert
                                        ? "bg-action-warning/10 text-action-warning"
                                        : "bg-action-success/10 text-action-success"
                                  }`}
                                  title={val}
                                >
                                  {val}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      <div className="mt-4 pt-3.5 border-t border-border space-y-2">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                          Roster & record links
                        </div>
                        {selectedNode.deepLinks.map((link, idx) => (
                          <button
                            key={idx}
                            onClick={() => handleTriggerAction(link)}
                            className={`w-full min-h-11 flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                              idx === 0
                                ? "bg-action-primary hover:bg-action-primary-hover text-white shadow-sm"
                                : "bg-surface hover:bg-surface-muted text-text-secondary border border-border"
                            }`}
                          >
                            <span className="truncate">{link.label}</span>
                            <Icon name="external" className="w-3.5 h-3.5 shrink-0 opacity-80" />
                          </button>
                        ))}
                        <div className="pt-1">
                          <RosterViewInLink
                            href={`${ROSTER_ROUTE_BY_AREA[activeAreaId]}?focusUserId=${encodeURIComponent(
                              selectedNode.id,
                            )}&date=${new Date().toISOString().slice(0, 10)}`}
                            label="Timeline Grid"
                          />
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {selectedNode && (
                  <div className="bg-surface rounded-2xl border border-border p-3.5 shadow-sm">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted mb-2">
                      Reporting lineage
                    </div>
                    <div className="space-y-1.5">
                      {getLineageList(effectiveNodes, selectedNode.id).map((ancestor, idx, arr) => {
                        const hue = getClusterHue(adapter, ancestor.clusterId);
                        const isLast = idx === arr.length - 1;
                        return (
                          <button
                            key={ancestor.id}
                            onClick={() => setSelectedNodeId(ancestor.id)}
                            className={`w-full min-h-11 flex items-center justify-between px-2.5 py-1.5 rounded-lg text-left text-xs transition-colors ${
                              isLast
                                ? "bg-action-primary text-white font-semibold"
                                : "hover:bg-surface-muted text-text-secondary"
                            }`}
                          >
                            <span className="flex items-center gap-2 truncate">
                              <span
                                className="w-2 h-2 rounded-full shrink-0"
                                style={{ backgroundColor: hue.hex }}
                              />
                              <span className="truncate">
                                {vpPrivacyMode &&
                                activeAreaId === "hostel" &&
                                ancestor.tier >= 2
                                  ? `Aggregate Unit (${ancestor.code})`
                                  : ancestor.name}
                              </span>
                            </span>
                            <span
                              className={`text-[10px] font-mono shrink-0 ${
                                isLast ? "text-white/75" : "text-text-muted"
                              }`}
                            >
                              T{ancestor.tier}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </aside>
            </div>
          </main>
        </div>

        {/* MODAL: SUBSTITUTE PICKER */}
        {isSubModalOpen && selectedNode && (
          <div className="fixed inset-0 z-50 bg-action-primary/40 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-surface rounded-2xl border border-border shadow-xl w-full max-w-md overflow-hidden">
              <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-text-primary">Preview substitute</h3>
                  <p className="text-xs text-text-muted mt-0.5 truncate">
                    Covering {selectedNode.name} ({selectedNode.code}) in this view only
                  </p>
                </div>
                <button
                  onClick={() => setIsSubModalOpen(false)}
                  aria-label="Close substitute picker"
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted"
                >
                  <Icon name="x" className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 space-y-2.5">
                <div className="text-[11px] font-semibold text-text-muted">
                  People available in this scope:
                </div>
                {effectiveNodes.filter((n) => n.id !== selectedNode.id).length === 0 ? (
                  <p className="text-xs text-text-muted">
                    No other people are available to assign.
                  </p>
                ) : (
                  effectiveNodes
                    .filter((n) => n.id !== selectedNode.id)
                    .slice(0, 20)
                    .map((cand) => (
                      <button
                        key={cand.id}
                        onClick={() => {
                          const targetId = selectedNode.id;
                          setSubstituteMap((prev) => ({ ...prev, [targetId]: cand.name }));
                          setIsSubModalOpen(false);
                          setDeepLinkPreview({
                            title: `Previewing substitute: ${cand.name}`,
                            route: "/api/org-map",
                            detail: `Local preview only — ${selectedNode.name} is not persisted as covered until a substitute is saved through the duty roster.`,
                          });
                        }}
                        className="w-full min-h-11 p-3 rounded-xl border border-border hover:border-border-strong hover:bg-surface-muted text-left transition-all flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-text-primary truncate">
                            {cand.name}
                          </div>
                          <div className="text-[11px] text-text-muted truncate">
                            {cand.code} · {cand.role}
                          </div>
                        </div>
                        <span className="text-[11px] font-semibold text-action-info shrink-0">
                          Assign →
                        </span>
                      </button>
                    ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* DEEP-LINK ROUTE PREVIEW TOAST */}
        {deepLinkPreview && (
          <div className="fixed bottom-4 right-4 z-50 max-w-md bg-surface text-text-primary p-4 rounded-2xl shadow-xl border border-border-strong flex items-start gap-3">
            <div className="w-8 h-8 rounded-xl bg-action-info/10 border border-action-info/25 text-action-info flex items-center justify-center shrink-0 mt-0.5">
              <Icon name="swap" className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-text-primary truncate">
                  {deepLinkPreview.title}
                </span>
                <button
                  onClick={() => setDeepLinkPreview(null)}
                  aria-label="Dismiss notification"
                  className="inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg text-text-muted hover:bg-surface-muted"
                >
                  <Icon name="x" className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="mt-1 inline-block px-2 py-0.5 rounded bg-surface-muted border border-border font-mono text-[10px] text-text-secondary">
                {deepLinkPreview.route}
              </div>
              <p className="text-[11px] text-text-secondary mt-1.5 leading-relaxed">
                {deepLinkPreview.detail}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * ============================================================================
 * REUSABLE <SpatialPeopleMap /> COMPONENT
 * ============================================================================
 */
export interface SpatialPeopleMapProps {
  adapter: AreaAdapter;
  nodes: SpatialNode[];
  layoutMode: "constellation" | "tree";
  setLayoutMode: (mode: "constellation" | "tree") => void;
  clusterFilter: string;
  setClusterFilter: (id: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  selectedNodeId: string;
  setSelectedNodeId: (id: string) => void;
  vpPrivacyMode: boolean;
  isClassZoomed: boolean;
  /** Node id to FLASH-pulse on mount (roster "Spatial View" deep-link). */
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
  focusPulseNodeId,
}: SpatialPeopleMapProps) {
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});
  const posRef = useRef<Record<string, { x: number; y: number }>>({});
  const animRef = useRef<number | null>(null);
  const [camera, setCamera] = useState({ x: 0, y: 0, scale: 1 });
  const dragRef = useRef({ active: false, startX: 0, startY: 0 });

  useEffect(() => {
    setCamera({ x: 0, y: 0, scale: 1 });
  }, [adapter.id]);

  const targetPositions = useMemo(() => {
    const targets: Record<string, { x: number; y: number }> = {};
    const cx = SVG_W / 2;
    const cy = SVG_H / 2 + 10;

    const rootNode =
      nodes.find((n) => n.parentId === null) || nodes.find((n) => n.tier === 0) || nodes[0];

    if (layoutMode === "constellation") {
      if (rootNode) targets[rootNode.id] = { x: cx, y: cy };

      const clusterIds = Array.from(
        new Set(
          nodes
            .filter((n) => n.id !== rootNode?.id)
            .map((n) => n.clusterId)
            .filter((id) => clusterFilter === "all" || id === clusterFilter),
        ),
      );
      const step = (Math.PI * 2) / Math.max(clusterIds.length, 1);

      clusterIds.forEach((clusterId, cIdx) => {
        const baseAngle = -Math.PI * 0.72 + cIdx * step;
        const clusterNodes = nodes.filter(
          (n) => n.clusterId === clusterId && n.id !== rootNode?.id,
        );
        if (clusterNodes.length === 0) return;

        const innerNodes = clusterNodes.filter((n) => n.tier <= 1);
        const outerNodes = clusterNodes.filter((n) => n.tier > 1);
        const r1 = clusterFilter === "all" ? 128 : 95;
        const r2 = clusterFilter === "all" ? 225 : 195;

        const place = (
          list: SpatialNode[],
          radius: number,
          maxFan: number,
          extraForTier: (node: SpatialNode, idx: number) => number,
        ) => {
          list.forEach((node, idx) => {
            const ang =
              baseAngle +
              (list.length === 1 ? 0 : (idx / (list.length - 1) - 0.5) * maxFan);
            const extra = extraForTier(node, idx);
            targets[node.id] = {
              x: cx + Math.cos(ang) * (radius + extra),
              y: cy + Math.sin(ang) * (radius + extra),
            };
          });
        };

        place(innerNodes, r1, Math.min(step * 0.6, 0.6), () => 0);
        place(
          outerNodes,
          r2,
          clusterFilter === "all" ? Math.min(step * 0.82, 0.88) : Math.PI * 1.1,
          (node, idx) => (node.tier >= 3 ? 52 : (idx % 2) * 18),
        );
      });

      nodes.forEach((n) => {
        if (!targets[n.id]) targets[n.id] = { x: cx, y: cy };
      });
    } else {
      const maxTier = Math.max(0, ...nodes.map((n) => n.tier));
      const visibleNodes = nodes.filter(
        (n) => clusterFilter === "all" || n.parentId === null || n.clusterId === clusterFilter,
      );
      const tierSet = Array.from(new Set(visibleNodes.map((n) => n.tier))).sort((a, b) => a - b);

      tierSet.forEach((tier) => {
        const rowNodes = visibleNodes.filter((n) => n.tier === tier);
        const count = rowNodes.length;
        if (count === 0) return;
        const padX = count === 1 ? SVG_W / 2 : 84;
        const usableW = SVG_W - padX * 2;

        rowNodes.forEach((node, idx) => {
          const x = count === 1 ? SVG_W / 2 : padX + (idx / (count - 1)) * usableW;
          const staggerY = count >= 7 && idx % 2 === 1 ? 30 : 0;
          const y = Math.min(SVG_H - 42, treeRowY(tier, maxTier) + staggerY);
          targets[node.id] = { x, y };
        });
      });

      nodes.forEach((n) => {
        if (!targets[n.id]) targets[n.id] = { x: cx, y: SVG_H / 2 };
      });
    }

    return targets;
  }, [nodes, layoutMode, clusterFilter]);

  // Smoothstep interpolation (60fps requestAnimationFrame)
  useEffect(() => {
    if (animRef.current) cancelAnimationFrame(animRef.current);

    const cx = SVG_W / 2;
    const cy = SVG_H / 2 + 10;
    const startMap: Record<string, { x: number; y: number }> = {};
    nodes.forEach((n) => {
      startMap[n.id] = posRef.current[n.id] || { x: cx, y: cy };
    });

    const duration = Object.keys(posRef.current).length === 0 ? INTRO_MS : MORPH_MS;
    const t0 = performance.now();

    const step = (now: number) => {
      const elapsed = now - t0;
      const k = smoothstep(0, duration, elapsed);
      const next: Record<string, { x: number; y: number }> = {};

      nodes.forEach((n) => {
        const s = startMap[n.id] || { x: cx, y: cy };
        const e = targetPositions[n.id] || { x: cx, y: cy };
        next[n.id] = {
          x: s.x + (e.x - s.x) * k,
          y: s.y + (e.y - s.y) * k,
        };
      });

      posRef.current = next;
      setPositions(next);

      if (elapsed < duration) {
        animRef.current = requestAnimationFrame(step);
      }
    };

    animRef.current = requestAnimationFrame(step);
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [targetPositions, nodes]);

  const lineageSet = useMemo(() => {
    const set = new Set<string>();
    if (!selectedNodeId) return set;
    set.add(selectedNodeId);
    let curr = nodes.find((n) => n.id === selectedNodeId);
    const guard = new Set<string>();
    while (curr && curr.parentId && !guard.has(curr.id)) {
      guard.add(curr.id);
      const pid = curr.parentId;
      set.add(pid);
      curr = nodes.find((n) => n.id === pid);
    }
    nodes.forEach((n) => {
      if (n.parentId === selectedNodeId) set.add(n.id);
    });
    return set;
  }, [nodes, selectedNodeId]);

  const searchLower = searchQuery.trim().toLowerCase();
  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || nodes[0];

  const isNodeVisible = useCallback(
    (node: SpatialNode) => {
      if (clusterFilter === "all") return true;
      return node.parentId === null || node.clusterId === clusterFilter;
    },
    [clusterFilter],
  );

  const isSmallScreen = false; // responsive layout handled via CSS

  return (
    <section className="flex-1 bg-surface rounded-2xl border border-border shadow-sm flex flex-col min-h-[340px] sm:min-h-[480px] lg:min-h-0 overflow-hidden relative">
      {/* Toolbar Header */}
      <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2.5 bg-surface z-10">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-text-primary">Spatial roster canvas</h2>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-surface-muted border border-border text-text-secondary">
              {layoutMode === "constellation" ? "Constellation" : "Org chart"}
            </span>
          </div>
          <p className="text-[11px] text-text-muted">
            Click a node to trace its reporting path · Drag canvas to pan
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Live search input */}
          <div className="relative">
            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted">
              <Icon name="search" className="w-3.5 h-3.5" />
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                const val = e.target.value;
                setSearchQuery(val);
                if (val.trim().length >= 2) {
                  const q = val.trim().toLowerCase();
                  const hit = nodes.find(
                    (n) =>
                      isNodeVisible(n) &&
                      (n.name.toLowerCase().includes(q) ||
                        n.code.toLowerCase().includes(q) ||
                        n.role.toLowerCase().includes(q)),
                  );
                  if (hit) setSelectedNodeId(hit.id);
                }
              }}
              placeholder="Find person or code…"
              aria-label="Search roster"
              className="min-h-11 pl-8 pr-10 w-full sm:w-56 text-xs bg-surface-muted border border-border rounded-lg text-text-primary placeholder:text-text-muted focus:outline-none focus:border-focus-ring focus:ring-2 focus:ring-focus-ring/20 transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-0 top-1/2 -translate-y-1/2 inline-flex min-h-11 min-w-11 items-center justify-center text-text-muted hover:text-text-primary"
              >
                <Icon name="x" className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Layout toggle */}
          <div className="inline-flex p-0.5 rounded-xl bg-surface-muted border border-border">
            <button
              onClick={() => setLayoutMode("constellation")}
              aria-pressed={layoutMode === "constellation"}
              className={`inline-flex min-h-11 items-center gap-1.5 px-3 rounded-lg text-xs transition-all ${
                layoutMode === "constellation"
                  ? "bg-surface text-text-primary font-semibold shadow-sm"
                  : "text-text-secondary font-medium hover:text-text-primary"
              }`}
            >
              <Icon
                name="orbit"
                className={`w-3.5 h-3.5 ${
                  layoutMode === "constellation" ? "text-action-info" : "text-text-muted"
                }`}
              />
              Constellation
            </button>
            <button
              onClick={() => setLayoutMode("tree")}
              aria-pressed={layoutMode === "tree"}
              className={`inline-flex min-h-11 items-center gap-1.5 px-3 rounded-lg text-xs transition-all ${
                layoutMode === "tree"
                  ? "bg-surface text-text-primary font-semibold shadow-sm"
                  : "text-text-secondary font-medium hover:text-text-primary"
              }`}
            >
              <Icon
                name="tree"
                className={`w-3.5 h-3.5 ${
                  layoutMode === "tree" ? "text-action-info" : "text-text-muted"
                }`}
              />
              Org chart
            </button>
          </div>
        </div>
      </div>

      {/* Cluster filter pills */}
      <div className="px-4 py-2 border-b border-border bg-surface-muted flex items-center gap-1.5 overflow-x-auto shrink-0 z-10">
        <button
          onClick={() => setClusterFilter("all")}
          aria-pressed={clusterFilter === "all"}
          className={`inline-flex min-h-11 items-center gap-1.5 px-3 rounded-full text-[11px] font-semibold transition-all shrink-0 ${
            clusterFilter === "all"
              ? "bg-action-primary text-white shadow-sm"
              : "bg-surface border border-border text-text-secondary hover:bg-canvas"
          }`}
        >
          <span>All clusters</span>
          <span className="opacity-75 font-mono">{nodes.length}</span>
        </button>

        {adapter.clusters.map((cluster) => {
          const hue = HUES[cluster.hue] || HUES.navy;
          const isActive = clusterFilter === cluster.id;
          const cnt = nodes.filter((n) => n.clusterId === cluster.id).length;
          return (
            <button
              key={cluster.id}
              onClick={() => setClusterFilter(isActive ? "all" : cluster.id)}
              aria-pressed={isActive}
              className={`inline-flex min-h-11 items-center gap-1.5 px-3 rounded-full text-[11px] transition-all shrink-0 ${
                isActive
                  ? "bg-action-primary text-white font-semibold shadow-sm"
                  : "bg-surface border border-border text-text-secondary font-medium hover:bg-canvas"
              }`}
            >
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: hue.hex }} />
              <span>{cluster.label}</span>
              <span className="text-[10px] opacity-70 font-mono">{cnt}</span>
            </button>
          );
        })}
      </div>

      {/* Interactive SVG canvas viewport */}
      <div
        onMouseDown={(e) => {
          if ((e.target as HTMLElement).closest(".spatial-node")) return;
          dragRef.current = {
            active: true,
            startX: e.clientX - camera.x,
            startY: e.clientY - camera.y,
          };
        }}
        onMouseMove={(e) => {
          if (!dragRef.current.active) return;
          setCamera((prev) => ({
            ...prev,
            x: e.clientX - dragRef.current.startX,
            y: e.clientY - dragRef.current.startY,
          }));
        }}
        onMouseUp={() => {
          dragRef.current.active = false;
        }}
        onMouseLeave={() => {
          dragRef.current.active = false;
        }}
        className="flex-1 relative overflow-hidden cursor-grab active:cursor-grabbing select-none"
        style={{
          backgroundColor: "var(--color-surface)",
          backgroundImage: "radial-gradient(var(--color-border) 1px, transparent 1px)",
          backgroundSize: "20px 20px",
        }}
      >
        <style>{`
          @keyframes flashPulseRing {
            0% { transform: scale(0.95); opacity: 0.95; }
            75% { transform: scale(1.95); opacity: 0; }
            100% { transform: scale(1.95); opacity: 0; }
          }
          @keyframes dashFlow {
            to { stroke-dashoffset: -24; }
          }
          .pulse-flash-ring {
            transform-box: fill-box;
            transform-origin: center;
            animation: flashPulseRing ${FLASH_MS}ms cubic-bezier(0.16, 1, 0.3, 1) infinite;
          }
          .delegation-arc {
            animation: dashFlow 1.4s linear infinite;
          }
        `}</style>

        <svg
          className="w-full h-full block text-text-primary"
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Spatial roster map"
        >
          <defs>
            <filter id="cardShadow" x="-25%" y="-25%" width="150%" height="150%">
              <feDropShadow
                dx="0"
                dy="2"
                stdDeviation="2.5"
                floodColor="currentColor"
                floodOpacity="0.10"
              />
            </filter>
            <filter id="tooltipShadow" x="-20%" y="-20%" width="140%" height="150%">
              <feDropShadow
                dx="0"
                dy="6"
                stdDeviation="6"
                floodColor="currentColor"
                floodOpacity="0.24"
              />
            </filter>
            <marker id="arrowHead" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
              <polygon points="0 0, 7 3.5, 0 7" fill={HUES.indigo.hex} />
            </marker>
          </defs>

          <g
            transform={`translate(${SVG_W / 2 + camera.x}, ${SVG_H / 2 + camera.y}) scale(${
              camera.scale
            }) translate(${-SVG_W / 2}, ${-SVG_H / 2})`}
          >
            {/* Layer 1: Orbital rings or tier guidelines */}
            {layoutMode === "constellation" ? (
              <g>
                <circle
                  cx={SVG_W / 2}
                  cy={SVG_H / 2 + 10}
                  r="128"
                  fill="none"
                  stroke="var(--color-border)"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
                <circle
                  cx={SVG_W / 2}
                  cy={SVG_H / 2 + 10}
                  r="228"
                  fill="none"
                  stroke="var(--color-border)"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
              </g>
            ) : (
              <g>
                {Array.from(new Set(nodes.map((n) => n.tier)))
                  .sort((a, b) => a - b)
                  .map((tier) => {
                    const maxTier = Math.max(0, ...nodes.map((n) => n.tier));
                    const y = treeRowY(tier, maxTier);
                    return (
                      <g key={tier}>
                        <line
                          x1="44"
                          y1={y}
                          x2={SVG_W - 44}
                          y2={y}
                          stroke="var(--color-border)"
                          strokeWidth="1"
                        />
                        <text
                          x="18"
                          y={y + 3}
                          fontSize="8.5"
                          fontFamily="JetBrains Mono, monospace"
                          fill="var(--color-text-muted)"
                        >
                          Tier {tier}
                        </text>
                      </g>
                    );
                  })}
              </g>
            )}

            {/* Layer 2: Reporting links */}
            <g>
              {nodes.map((node: SpatialNode) => {
                if (!node.parentId || !isNodeVisible(node)) return null;
                const parentNode = nodes.find((n) => n.id === node.parentId);
                if (parentNode && !isNodeVisible(parentNode)) return null;
                const p1 = positions[node.parentId];
                const p2 = positions[node.id];
                if (!p1 || !p2) return null;

                const isLineage = lineageSet.has(node.id) && lineageSet.has(node.parentId);
                const hue = getClusterHue(adapter, node.clusterId);

                let d = "";
                if (layoutMode === "tree") {
                  const midY = (p1.y + p2.y) / 2;
                  d = `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} C ${p1.x.toFixed(1)} ${midY.toFixed(
                    1,
                  )}, ${p2.x.toFixed(1)} ${midY.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
                } else {
                  const ctrlX = (p1.x + p2.x) * 0.46 + (SVG_W / 2) * 0.08;
                  const ctrlY = (p1.y + p2.y) * 0.46 + (SVG_H / 2 + 10) * 0.08;
                  d = `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(
                    1,
                  )}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
                }

                return (
                  <path
                    key={`link-${node.id}`}
                    d={d}
                    fill="none"
                    stroke={isLineage ? hue.hex : "var(--color-border-strong)"}
                    strokeWidth={isLineage ? 2.5 : 1.3}
                    strokeOpacity={isLineage ? 0.95 : 0.28}
                  />
                );
              })}
            </g>

            {/* Layer 2B: Active delegation arcs */}
            <g>
              {(adapter.delegations || []).map((del, idx) => {
                const fromNode = nodes.find((n) => n.id === del.fromId);
                const toNode = nodes.find((n) => n.id === del.toId);
                if ((fromNode && !isNodeVisible(fromNode)) || (toNode && !isNodeVisible(toNode))) {
                  return null;
                }
                const p1 = positions[del.fromId];
                const p2 = positions[del.toId];
                if (!p1 || !p2) return null;

                const midX = (p1.x + p2.x) / 2 - 44;
                const midY = (p1.y + p2.y) / 2 - 36;
                const d = `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(
                  1,
                )}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;

                return (
                  <g key={`del-${idx}`}>
                    <path
                      d={d}
                      fill="none"
                      stroke={HUES.indigo.hex}
                      strokeWidth="2.2"
                      strokeDasharray="6 4"
                      markerEnd="url(#arrowHead)"
                      className="delegation-arc"
                    />
                    <g transform={`translate(${(midX - 68).toFixed(1)}, ${(midY - 14).toFixed(1)})`}>
                      <rect
                        width="148"
                        height="20"
                        rx="6"
                        fill={HUES.indigo.bg}
                        stroke={HUES.indigo.border}
                        strokeWidth="1"
                      />
                      <text
                        x="74"
                        y="13"
                        textAnchor="middle"
                        fontSize="9"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                        fill={HUES.indigo.text}
                      >
                        {del.label.slice(0, 22)}
                      </text>
                    </g>
                  </g>
                );
              })}
            </g>

            {/* Layer 3: Entity nodes */}
            <g>
              {nodes.map((node: SpatialNode) => {
                if (!isNodeVisible(node)) return null;
                const pos = positions[node.id];
                if (!pos) return null;

                const isSelected = node.id === selectedNodeId;
                const isInLineage = lineageSet.has(node.id);
                const hue = getClusterHue(adapter, node.clusterId);

                const isRoot = node.tier === 0 && node.parentId === null;
                const isAggClass = Boolean(node.isAggregatedClass);
                const radius = isRoot ? 24 : isAggClass ? 21 : node.tier <= 1 ? 19 : 16;

                const isSearchHit =
                  searchLower.length > 0 &&
                  (node.name.toLowerCase().includes(searchLower) ||
                    node.code.toLowerCase().includes(searchLower) ||
                    node.role.toLowerCase().includes(searchLower));

                const isFocusPulse = Boolean(focusPulseNodeId) && node.id === focusPulseNodeId;

                const nodeOpacity =
                  searchLower.length > 0
                    ? isSearchHit || isSelected
                      ? 1
                      : 0.22
                    : isInLineage
                      ? 1
                      : 0.22;

                const displayLabel =
                  vpPrivacyMode && adapter.id === "hostel" && node.tier >= 2
                    ? node.code
                    : isAggClass
                      ? node.code
                      : node.name.split(" ")[0];

                return (
                  <g
                    key={node.id}
                    className="spatial-node cursor-pointer"
                    opacity={nodeOpacity}
                    transform={`translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)})`}
                    onClick={() => setSelectedNodeId(node.id)}
                    role="button"
                    tabIndex={0}
                    aria-label={`${node.name} — ${node.role}`}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedNodeId(node.id);
                      }
                    }}
                  >
                    {(isSearchHit || isFocusPulse) && (
                      <circle
                        r={radius + 7}
                        fill="none"
                        stroke={hue.hex}
                        strokeWidth="2.5"
                        className="pulse-flash-ring"
                      />
                    )}

                    {isSelected && (
                      <circle
                        r={radius + 6}
                        fill={hue.hex}
                        fillOpacity="0.15"
                        stroke={hue.hex}
                        strokeWidth="2"
                      />
                    )}

                    {isAggClass ? (
                      <rect
                        x={-radius}
                        y={-radius + 3}
                        width={radius * 2}
                        height={(radius - 3) * 2}
                        rx="10"
                        fill="var(--color-surface)"
                        stroke={isSelected ? hue.hex : "var(--color-border-strong)"}
                        strokeWidth={isSelected ? 2.8 : 2}
                        filter="url(#cardShadow)"
                      />
                    ) : (
                      <circle
                        r={radius}
                        fill={
                          isRoot ? "var(--color-action-primary)" : "var(--color-surface)"
                        }
                        stroke={
                          isSelected || isInLineage
                            ? hue.hex
                            : "var(--color-border-strong)"
                        }
                        strokeWidth={isSelected ? 3 : 2.2}
                        filter="url(#cardShadow)"
                      />
                    )}

                    {!isRoot && !isAggClass && (
                      <circle r={radius - 3.5} fill={hue.hex} fillOpacity="0.12" />
                    )}

                    <text
                      y="1"
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontSize={isRoot ? "11" : "9.5"}
                      fontWeight="700"
                      fontFamily="JetBrains Mono, monospace"
                      fill={isRoot ? "var(--color-surface)" : hue.hex}
                    >
                      {node.initials}
                    </text>

                    <circle
                      cx={(radius * 0.72).toFixed(1)}
                      cy={(radius * 0.72).toFixed(1)}
                      r="4"
                      fill={NODE_STATUS_COLOR[node.status] ?? "var(--color-border-strong)"}
                      stroke="var(--color-surface)"
                      strokeWidth="1.5"
                    />

                    <text
                      y={radius + 13}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight={isSelected ? "700" : "500"}
                      fill={
                        isSelected ? "var(--color-text-primary)" : "var(--color-text-secondary)"
                      }
                    >
                      {displayLabel}
                    </text>
                  </g>
                );
              })}
            </g>

            {/* Layer 4: Selected node tooltip */}
            {selectedNode && isNodeVisible(selectedNode) && positions[selectedNode.id] && (
              <g
                transform={`translate(${Math.max(
                  14,
                  Math.min(SVG_W - 196, positions[selectedNode.id].x - 91),
                ).toFixed(1)}, ${(positions[selectedNode.id].y < 105
                  ? positions[selectedNode.id].y + 32
                  : positions[selectedNode.id].y - 74
                ).toFixed(1)})`}
                filter="url(#tooltipShadow)"
                pointerEvents="none"
              >
                <rect
                  width="182"
                  height="46"
                  rx="10"
                  fill="var(--color-action-primary)"
                />
                <circle
                  cx="14"
                  cy="16"
                  r="4"
                  fill={getClusterHue(adapter, selectedNode.clusterId).hex}
                />
                <text
                  x="24"
                  y="19"
                  fontSize="11"
                  fontWeight="700"
                  fill="var(--color-surface)"
                >
                  {vpPrivacyMode && adapter.id === "hostel" && selectedNode.tier >= 2
                    ? `Masked Unit (${selectedNode.code})`
                    : selectedNode.name.slice(0, 22)}
                </text>
                <text
                  x="14"
                  y="34"
                  fontSize="9.5"
                  fill="var(--color-surface)"
                  fillOpacity="0.75"
                >
                  {selectedNode.role.slice(0, 29)}
                </text>
              </g>
            )}
          </g>
        </svg>

        {/* Bottom-left legend */}
        <div className="hidden sm:flex absolute bottom-3 left-3 flex-wrap items-center gap-2 pointer-events-none">
          <div className="bg-surface/95 backdrop-blur-sm border border-border rounded-lg px-2.5 py-1.5 shadow-sm flex items-center gap-3 text-[11px] text-text-secondary">
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-action-success" /> Active
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-action-warning" /> Leave / delegated
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-action-danger" /> Alert
            </span>
          </div>
        </div>

        {/* Bottom-right zoom & fit controls */}
        <div className="absolute bottom-3 right-3 flex items-center gap-1 bg-surface/95 backdrop-blur-sm border border-border rounded-lg p-1 shadow-sm">
          <button
            onClick={() =>
              setCamera((c) => ({ ...c, scale: Math.max(0.65, +(c.scale - 0.15).toFixed(2)) }))
            }
            aria-label="Zoom out"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-surface-muted text-xs font-bold text-text-secondary"
          >
            −
          </button>
          <span className="px-1.5 text-[11px] font-mono text-text-secondary min-w-[42px] text-center">
            {Math.round(camera.scale * 100)}%
          </span>
          <button
            onClick={() =>
              setCamera((c) => ({ ...c, scale: Math.min(1.85, +(c.scale + 0.15).toFixed(2)) }))
            }
            aria-label="Zoom in"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg hover:bg-surface-muted text-xs font-bold text-text-secondary"
          >
            +
          </button>
          <div className="w-px h-4 bg-border mx-0.5" />
          <button
            onClick={() => setCamera({ x: 0, y: 0, scale: 1 })}
            className="inline-flex min-h-11 items-center justify-center px-3 rounded-lg hover:bg-surface-muted text-[11px] font-semibold text-text-secondary"
          >
            Fit
          </button>
        </div>
      </div>
    </section>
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
          ? "text-text-primary font-sans antialiased"
          : "min-h-dvh bg-canvas p-2 sm:p-4 lg:p-6 text-text-primary font-sans antialiased"
      }
    >
      <div
        role={error ? "alert" : "status"}
        className="max-w-xl mx-auto bg-surface border border-border rounded-2xl p-6 text-center shadow-sm"
      >
        <div
          className={`w-11 h-11 mx-auto rounded-xl border flex items-center justify-center ${
            error
              ? "bg-action-danger/10 text-action-danger border-action-danger/25"
              : "bg-surface-muted text-text-secondary border-border"
          }`}
        >
          <Icon name={error ? "alert" : "users"} className="w-5 h-5" />
        </div>
        <h2 className="mt-3 text-sm font-bold text-text-primary">{title}</h2>
        {description && (
          <p className="mt-1 text-xs text-text-muted leading-relaxed">{description}</p>
        )}
        {onRetry && (
          <button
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

function StatusBadge({ status }: { status: NodeStatus }) {
  if (status === "online") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-action-success/10 text-action-success border border-action-success/25 shrink-0">
        <span className="w-1.5 h-1.5 rounded-full bg-action-success" />
        Active
      </span>
    );
  }
  if (status === "alert") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-action-danger/10 text-action-danger border border-action-danger/25 shrink-0">
        <span className="w-1.5 h-1.5 rounded-full bg-action-danger animate-ping" />
        Alert
      </span>
    );
  }
  if (status === "offline") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-surface-muted text-text-muted border border-border shrink-0">
        <span className="w-1.5 h-1.5 rounded-full bg-border-strong" />
        Offline
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-action-warning/10 text-action-warning border border-action-warning/25 shrink-0">
      <span className="w-1.5 h-1.5 rounded-full bg-action-warning" />
      {status === "delegated" ? "Delegated" : "Leave"}
    </span>
  );
}

function getClusterHue(adapter: AreaAdapter, clusterId: string) {
  const cluster = adapter.clusters.find((c) => c.id === clusterId);
  return HUES[cluster?.hue ?? "navy"] || HUES.navy;
}

function getLineageList(nodes: SpatialNode[], targetId: string): SpatialNode[] {
  const chain: SpatialNode[] = [];
  let curr = nodes.find((n) => n.id === targetId);
  const guard = new Set<string>();
  while (curr && !guard.has(curr.id)) {
    guard.add(curr.id);
    chain.unshift(curr);
    const pid = curr.parentId;
    curr = pid ? nodes.find((n) => n.id === pid) : undefined;
  }
  return chain;
}

export default SpatialPeopleMapWorkspace;
