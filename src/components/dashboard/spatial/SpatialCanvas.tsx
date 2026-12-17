"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  LocateFixed,
  Maximize2,
  Minus,
  Network,
  Orbit,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";
import {
  HUES,
  type AreaAdapter,
  type NodeStatus,
  type SpatialNode,
} from "@/lib/org-map-adapters";
import {
  FLASH_MS,
  INTRO_MS,
  MORPH_MS,
  NODE_STATUS_COLOR,
  SVG_H,
  SVG_W,
  clamp,
  computeLineageSet,
  computeSpatialTargets,
  constellationRingRadii,
  getClusterHue,
  isNodeVisible,
  isVpPrivacyMasked,
  nodeDisplayLabel,
  smoothstep,
  treeRowY,
  type LayoutMode,
  type PositionMap,
} from "./spatial-layout";

const MIN_SCALE = 0.55;
const MAX_SCALE = 2.2;

export interface SpatialCanvasProps {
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
  /** Node id to FLASH-pulse on arrival (roster "Spatial View" deep-link). */
  focusPulseNodeId?: string;
}

interface Camera {
  x: number;
  y: number;
  scale: number;
}

const DEFAULT_CAMERA: Camera = { x: 0, y: 0, scale: 1 };

function clampCamera(camera: Camera): Camera {
  return {
    ...camera,
    x: clamp(camera.x, -SVG_W, SVG_W),
    y: clamp(camera.y, -SVG_H, SVG_H),
  };
}

function NodeStatusDot({ status }: { status: NodeStatus }) {
  return (
    <span
      className="inline-block h-2 w-2 shrink-0 rounded-full border border-surface"
      style={{ backgroundColor: NODE_STATUS_COLOR[status] ?? "var(--color-border-strong)" }}
      aria-hidden="true"
    />
  );
}

export function SpatialCanvas({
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
}: SpatialCanvasProps) {
  const [positions, setPositions] = useState<PositionMap>({});
  const posRef = useRef<PositionMap>({});
  const animRef = useRef<number | null>(null);
  const [camera, setCamera] = useState<Camera>(DEFAULT_CAMERA);
  const cameraRef = useRef<Camera>(DEFAULT_CAMERA);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [pulseNodeId, setPulseNodeId] = useState<string | null>(focusPulseNodeId ?? null);
  const [showDirectory, setShowDirectory] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const panRef = useRef<{ pointerId: number; lastX: number; lastY: number } | null>(null);
  const pinchRef = useRef<{
    dist: number;
    scale: number;
    midX: number;
    midY: number;
    camX: number;
    camY: number;
  } | null>(null);

  useEffect(() => {
    cameraRef.current = camera;
  }, [camera]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setPrefersReducedMotion(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    setCamera(DEFAULT_CAMERA);
  }, [adapter.id]);

  useEffect(() => {
    if (!focusPulseNodeId) return;
    setPulseNodeId(focusPulseNodeId);
    const timer = window.setTimeout(() => setPulseNodeId(null), FLASH_MS + 120);
    return () => window.clearTimeout(timer);
  }, [focusPulseNodeId]);

  const visibleNodes = useMemo(
    () => nodes.filter((node) => isNodeVisible(node, clusterFilter)),
    [nodes, clusterFilter],
  );

  const targetPositions = useMemo(
    () => computeSpatialTargets(nodes, layoutMode, clusterFilter),
    [nodes, layoutMode, clusterFilter],
  );

  // Smoothstep interpolation of node positions on layout/scope changes.
  useEffect(() => {
    if (animRef.current) cancelAnimationFrame(animRef.current);

    if (prefersReducedMotion) {
      posRef.current = targetPositions;
      setPositions(targetPositions);
      return;
    }

    const cx = SVG_W / 2;
    const cy = SVG_H / 2 + 8;
    const startMap: PositionMap = {};
    nodes.forEach((node) => {
      startMap[node.id] = posRef.current[node.id] || { x: cx, y: cy };
    });
    const duration = Object.keys(posRef.current).length === 0 ? INTRO_MS : MORPH_MS;
    const t0 = performance.now();

    const step = (now: number) => {
      const k = smoothstep(0, duration, now - t0);
      const next: PositionMap = {};
      nodes.forEach((node) => {
        const start = startMap[node.id] || { x: cx, y: cy };
        const end = targetPositions[node.id] || { x: cx, y: cy };
        next[node.id] = {
          x: start.x + (end.x - start.x) * k,
          y: start.y + (end.y - start.y) * k,
        };
      });
      posRef.current = next;
      setPositions(next);
      if (now - t0 < duration) {
        animRef.current = requestAnimationFrame(step);
      }
    };

    animRef.current = requestAnimationFrame(step);
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, [nodes, targetPositions, prefersReducedMotion]);

  const lineageSet = useMemo(
    () => computeLineageSet(nodes, selectedNodeId),
    [nodes, selectedNodeId],
  );

  const selectedNode = useMemo(
    () => nodes.find((node) => node.id === selectedNodeId) || nodes[0],
    [nodes, selectedNodeId],
  );

  const searchLower = searchQuery.trim().toLowerCase();

  const matchesSearch = useCallback(
    (node: SpatialNode) => {
      if (!searchLower) return false;
      return (
        node.name.toLowerCase().includes(searchLower) ||
        node.code.toLowerCase().includes(searchLower) ||
        node.role.toLowerCase().includes(searchLower) ||
        node.scope.toLowerCase().includes(searchLower)
      );
    },
    [searchLower],
  );

  const directory = useMemo(() => {
    if (!searchLower) return { nodes: visibleNodes, hasHits: true };
    const hits = visibleNodes.filter(matchesSearch);
    return { nodes: hits.length > 0 ? hits : visibleNodes, hasHits: hits.length > 0 };
  }, [visibleNodes, searchLower, matchesSearch]);
  const directoryNodes = directory.nodes;

  const guideClusterCount = useMemo(() => {
    const rootId = nodes.find((n) => n.parentId === null && n.tier === 0)?.id;
    const ids = new Set(
      visibleNodes
        .filter((n) => n.id !== rootId)
        .map((n) => n.clusterId),
    );
    return Math.max(ids.size, 1);
  }, [nodes, visibleNodes]);

  const rings = constellationRingRadii(guideClusterCount);

  // Native non-passive wheel listener so ctrl+wheel / trackpad pinch zooms the map.
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const factor = Math.exp(-event.deltaY * 0.0015);
      setCamera((prev) => ({
        ...prev,
        scale: clamp(Number((prev.scale * factor).toFixed(3)), MIN_SCALE, MAX_SCALE),
      }));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const zoomBy = useCallback((delta: number) => {
    setCamera((prev) => ({
      ...prev,
      scale: clamp(Number((prev.scale + delta).toFixed(2)), MIN_SCALE, MAX_SCALE),
    }));
  }, []);

  const resetCamera = useCallback(() => setCamera(DEFAULT_CAMERA), []);

  const centerOnNode = useCallback(
    (nodeId: string) => {
      const pos = posRef.current[nodeId] ?? targetPositions[nodeId];
      if (!pos) return;
      setCamera((prev) => ({
        scale: prev.scale,
        x: clamp(-(pos.x - SVG_W / 2) * prev.scale, -SVG_W, SVG_W),
        y: clamp(-(pos.y - SVG_H / 2) * prev.scale, -SVG_H, SVG_H),
      }));
    },
    [targetPositions],
  );

  const handleCanvasKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    const panStep = 46;
    switch (event.key) {
      case "+":
      case "=":
        event.preventDefault();
        zoomBy(0.15);
        break;
      case "-":
      case "_":
        event.preventDefault();
        zoomBy(-0.15);
        break;
      case "0":
        event.preventDefault();
        resetCamera();
        break;
      case "ArrowLeft":
        event.preventDefault();
        setCamera((prev) => clampCamera({ ...prev, x: prev.x + panStep }));
        break;
      case "ArrowRight":
        event.preventDefault();
        setCamera((prev) => clampCamera({ ...prev, x: prev.x - panStep }));
        break;
      case "ArrowUp":
        event.preventDefault();
        setCamera((prev) => clampCamera({ ...prev, y: prev.y + panStep }));
        break;
      case "ArrowDown":
        event.preventDefault();
        setCamera((prev) => clampCamera({ ...prev, y: prev.y - panStep }));
        break;
      default:
        break;
    }
  };

  const startPinch = useCallback(() => {
    const points = Array.from(pointersRef.current.values());
    if (points.length < 2) return;
    const [a, b] = points;
    const cam = cameraRef.current;
    pinchRef.current = {
      dist: Math.hypot(b.x - a.x, b.y - a.y) || 1,
      scale: cam.scale,
      midX: (a.x + b.x) / 2,
      midY: (a.y + b.y) / 2,
      camX: cam.x,
      camY: cam.y,
    };
    panRef.current = null;
  }, []);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    const target = event.target as Element;
    if (target.closest(".spatial-node") || target.closest("button")) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (event.pointerType !== "touch") {
      event.currentTarget.focus({ preventScroll: true });
    }
    viewportRef.current?.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointersRef.current.size >= 2) {
      startPinch();
    } else {
      panRef.current = {
        pointerId: event.pointerId,
        lastX: event.clientX,
        lastY: event.clientY,
      };
    }
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (pointersRef.current.size >= 2) {
      const pinch = pinchRef.current;
      const points = Array.from(pointersRef.current.values());
      if (!pinch || points.length < 2) return;
      const [a, b] = points;
      const dist = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      const scale = clamp(
        Number((pinch.scale * (dist / pinch.dist)).toFixed(3)),
        MIN_SCALE,
        MAX_SCALE,
      );
      setCamera(
        clampCamera({
          scale,
          x: pinch.camX + (midX - pinch.midX),
          y: pinch.camY + (midY - pinch.midY),
        }),
      );
      return;
    }

    const pan = panRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    const dx = event.clientX - pan.lastX;
    const dy = event.clientY - pan.lastY;
    pan.lastX = event.clientX;
    pan.lastY = event.clientY;
    setCamera((prev) => clampCamera({ ...prev, x: prev.x + dx, y: prev.y + dy }));
  };

  const endPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;
    if (panRef.current?.pointerId === event.pointerId) panRef.current = null;
    const remaining = Array.from(pointersRef.current.entries())[0];
    if (remaining) {
      panRef.current = {
        pointerId: remaining[0],
        lastX: remaining[1].x,
        lastY: remaining[1].y,
      };
    }
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    const trimmed = value.trim().toLowerCase();
    if (trimmed.length >= 2) {
      const hit = nodes.find(
        (node) =>
          isNodeVisible(node, clusterFilter) &&
          (node.name.toLowerCase().includes(trimmed) ||
            node.code.toLowerCase().includes(trimmed) ||
            node.role.toLowerCase().includes(trimmed)),
      );
      if (hit) setSelectedNodeId(hit.id);
    }
  };

  const selectAndCenter = (nodeId: string) => {
    setSelectedNodeId(nodeId);
    centerOnNode(nodeId);
  };

  const visibleTiers = Array.from(new Set(visibleNodes.map((n) => n.tier))).sort((a, b) => a - b);
  const maxTier = Math.max(0, ...visibleNodes.map((n) => n.tier));

  return (
    <section className="relative flex flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-sm lg:min-h-0">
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
        .spatial-node {
          cursor: pointer;
          outline: none;
        }
        .spatial-node:focus-visible {
          outline: 2px solid var(--color-focus-ring);
          outline-offset: 3px;
          border-radius: 999px;
        }
        @media (prefers-reduced-motion: reduce) {
          .pulse-flash-ring,
          .delegation-arc {
            animation: none;
          }
        }
      `}</style>

      {/* Toolbar */}
      <div className="z-10 flex flex-wrap items-center justify-between gap-2.5 border-b border-border bg-surface px-3 py-2.5 sm:px-4 sm:py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-text-primary">Spatial roster canvas</h2>
            <span className="rounded border border-border bg-surface-muted px-2 py-0.5 font-mono text-[10px] text-text-secondary">
              {layoutMode === "constellation" ? "Constellation" : "Org chart"}
            </span>
          </div>
          <p className="text-[11px] text-text-muted">
            Select a node to trace its reporting path · Drag to pan · Pinch or scroll to zoom
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="relative min-w-0 flex-1 sm:flex-none">
            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-text-muted">
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => handleSearchChange(event.target.value)}
              placeholder="Find person, code, or role…"
              aria-label="Search roster"
              className="min-h-11 w-full rounded-lg border border-border bg-surface-muted pl-8 pr-10 text-xs text-text-primary placeholder:text-text-muted transition-all focus:border-focus-ring focus:outline-none focus:ring-2 focus:ring-focus-ring/20 sm:w-56"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-0 top-1/2 inline-flex min-h-11 min-w-11 -translate-y-1/2 items-center justify-center text-text-muted hover:text-text-primary"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="inline-flex rounded-xl border border-border bg-surface-muted p-0.5">
            <button
              type="button"
              onClick={() => setLayoutMode("constellation")}
              aria-pressed={layoutMode === "constellation"}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-[11px] transition-all sm:px-3 sm:text-xs ${
                layoutMode === "constellation"
                  ? "bg-surface font-semibold text-text-primary shadow-sm"
                  : "font-medium text-text-secondary hover:text-text-primary"
              }`}
            >
              <Orbit
                className={`h-3.5 w-3.5 ${
                  layoutMode === "constellation" ? "text-action-info" : "text-text-muted"
                }`}
                aria-hidden="true"
              />
              Constellation
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode("tree")}
              aria-pressed={layoutMode === "tree"}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2.5 text-[11px] transition-all sm:px-3 sm:text-xs ${
                layoutMode === "tree"
                  ? "bg-surface font-semibold text-text-primary shadow-sm"
                  : "font-medium text-text-secondary hover:text-text-primary"
              }`}
            >
              <Network
                className={`h-3.5 w-3.5 ${
                  layoutMode === "tree" ? "text-action-info" : "text-text-muted"
                }`}
                aria-hidden="true"
              />
              Org chart
            </button>
          </div>
        </div>
      </div>

      {/* Cluster filter pills */}
      <div className="z-10 flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-border bg-surface-muted px-3 py-1.5 sm:px-4 sm:py-2">
        <button
          type="button"
          onClick={() => setClusterFilter("all")}
          aria-pressed={clusterFilter === "all"}
          className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold transition-all ${
            clusterFilter === "all"
              ? "bg-action-primary text-white shadow-sm"
              : "border border-border bg-surface text-text-secondary hover:bg-canvas"
          }`}
        >
          <span>All clusters</span>
          <span className="font-mono opacity-75">{nodes.length}</span>
        </button>

        {adapter.clusters.map((cluster) => {
          const hue = HUES[cluster.hue] || HUES.navy;
          const isActive = clusterFilter === cluster.id;
          const count = nodes.filter((node) => node.clusterId === cluster.id).length;
          return (
            <button
              key={cluster.id}
              type="button"
              onClick={() => setClusterFilter(isActive ? "all" : cluster.id)}
              aria-pressed={isActive}
              className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-[11px] transition-all ${
                isActive
                  ? "bg-action-primary font-semibold text-white shadow-sm"
                  : "border border-border bg-surface font-medium text-text-secondary hover:bg-canvas"
              }`}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: hue.hex }}
                aria-hidden="true"
              />
              <span>{cluster.label}</span>
              <span className="font-mono text-[10px] opacity-70">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Interactive SVG viewport */}
      <div
        ref={viewportRef}
        tabIndex={0}
        role="region"
        aria-label="Spatial roster map viewport. Use arrow keys to pan, plus and minus to zoom, zero to reset."
        onKeyDown={handleCanvasKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endPointer}
        onPointerCancel={endPointer}
        onLostPointerCapture={endPointer}
        className="relative h-[360px] min-h-[340px] flex-1 touch-none select-none overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-focus-ring sm:h-[460px] lg:h-auto lg:min-h-[420px]"
        style={{
          backgroundColor: "var(--color-surface)",
          backgroundImage: "radial-gradient(var(--color-border) 1px, transparent 1px)",
          backgroundSize: "20px 20px",
          cursor: "grab",
        }}
      >
        <svg
          className="block h-full w-full text-text-primary"
          viewBox={`0 0 ${SVG_W} ${SVG_H}`}
          preserveAspectRatio="xMidYMid meet"
          role="group"
          aria-label="Interactive spatial roster map"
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
                  cy={SVG_H / 2 + 8}
                  r={rings.inner}
                  fill="none"
                  stroke="var(--color-border)"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
                <circle
                  cx={SVG_W / 2}
                  cy={SVG_H / 2 + 8}
                  r={rings.outer}
                  fill="none"
                  stroke="var(--color-border)"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
              </g>
            ) : (
              <g>
                {visibleTiers.map((tier) => {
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
                        x="14"
                        y={y + 3}
                        fontSize="9"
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
              {nodes.map((node) => {
                if (!node.parentId || !isNodeVisible(node, clusterFilter)) return null;
                const parentNode = nodes.find((n) => n.id === node.parentId);
                if (!parentNode || !isNodeVisible(parentNode, clusterFilter)) return null;
                const from = positions[parentNode.id];
                const to = positions[node.id];
                if (!from || !to) return null;

                const isLineage = lineageSet.has(node.id) && lineageSet.has(parentNode.id);
                const hue = getClusterHue(adapter, node.clusterId);
                let d: string;
                if (layoutMode === "tree") {
                  const midY = (from.y + to.y) / 2;
                  d = `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} C ${from.x.toFixed(1)} ${midY.toFixed(
                    1,
                  )}, ${to.x.toFixed(1)} ${midY.toFixed(1)}, ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
                } else {
                  const ctrlX = (from.x + to.x) * 0.46 + (SVG_W / 2) * 0.08;
                  const ctrlY = (from.y + to.y) * 0.46 + (SVG_H / 2 + 8) * 0.08;
                  d = `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${ctrlX.toFixed(1)} ${ctrlY.toFixed(
                    1,
                  )}, ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
                }

                return (
                  <path
                    key={`link-${node.id}`}
                    d={d}
                    fill="none"
                    stroke={isLineage ? hue.hex : "var(--color-border-strong)"}
                    strokeWidth={isLineage ? 2.5 : 1.3}
                    strokeOpacity={isLineage ? 0.95 : 0.3}
                  />
                );
              })}
            </g>

            {/* Layer 2B: Active delegation arcs */}
            <g>
              {(adapter.delegations || []).map((delegation, index) => {
                const fromNode = nodes.find((n) => n.id === delegation.fromId);
                const toNode = nodes.find((n) => n.id === delegation.toId);
                if (
                  (fromNode && !isNodeVisible(fromNode, clusterFilter)) ||
                  (toNode && !isNodeVisible(toNode, clusterFilter))
                ) {
                  return null;
                }
                const from = positions[delegation.fromId];
                const to = positions[delegation.toId];
                if (!from || !to) return null;

                const midX = (from.x + to.x) / 2 - 44;
                const midY = (from.y + to.y) / 2 - 36;
                const d = `M ${from.x.toFixed(1)} ${from.y.toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(
                  1,
                )}, ${to.x.toFixed(1)} ${to.y.toFixed(1)}`;
                const labelW = clamp(30 + delegation.label.length * 6, 112, 196);
                const labelX = clamp(midX - labelW / 2, 12, SVG_W - labelW - 12);
                const labelY = clamp(midY - 14, 12, SVG_H - 32);

                return (
                  <g key={`del-${index}`}>
                    <path
                      d={d}
                      fill="none"
                      stroke={HUES.indigo.hex}
                      strokeWidth="2.2"
                      strokeDasharray="6 4"
                      markerEnd="url(#arrowHead)"
                      className="delegation-arc"
                    />
                    <g transform={`translate(${labelX.toFixed(1)}, ${labelY.toFixed(1)})`}>
                      <rect
                        width={labelW}
                        height="20"
                        rx="6"
                        fill={HUES.indigo.bg}
                        stroke={HUES.indigo.border}
                        strokeWidth="1"
                      />
                      <text
                        x={labelW / 2}
                        y="13"
                        textAnchor="middle"
                        fontSize="9"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                        fill={HUES.indigo.text}
                      >
                        {delegation.label.slice(0, 26)}
                      </text>
                    </g>
                  </g>
                );
              })}
            </g>

            {/* Layer 3: Entity nodes */}
            <g>
              {nodes.map((node) => {
                if (!isNodeVisible(node, clusterFilter)) return null;
                const pos = positions[node.id];
                if (!pos) return null;

                const isSelected = node.id === selectedNodeId;
                const isInLineage = lineageSet.has(node.id);
                const hue = getClusterHue(adapter, node.clusterId);
                const isRoot = node.tier === 0 && node.parentId === null;
                const isAggClass = Boolean(node.isAggregatedClass);
                const radius = isRoot ? 25 : isAggClass ? 21 : node.tier <= 1 ? 19 : 16;
                const isSearchHit = matchesSearch(node);
                const isPulse = Boolean(pulseNodeId) && node.id === pulseNodeId;
                const privacyMasked = isVpPrivacyMasked(adapter, adapter.id, node, vpPrivacyMode);
                const label = nodeDisplayLabel(node, privacyMasked);

                const nodeOpacity = searchLower
                  ? isSearchHit || isSelected
                    ? 1
                    : 0.2
                  : isInLineage
                    ? 1
                    : 0.68;

                return (
                  <g
                    key={node.id}
                    className="spatial-node"
                    opacity={nodeOpacity}
                    transform={`translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)})`}
                    onClick={() => setSelectedNodeId(node.id)}
                    onDoubleClick={() => selectAndCenter(node.id)}
                    role="button"
                    tabIndex={0}
                    aria-pressed={isSelected}
                    aria-label={`${privacyMasked ? `Masked aggregate unit ${node.code}` : `${node.name}, ${node.role}`}${
                      node.statusText ? `, ${node.statusText}` : ""
                    }`}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        setSelectedNodeId(node.id);
                      }
                    }}
                  >
                    {(isSearchHit || isPulse) && (
                      <circle
                        r={radius + 8}
                        fill="none"
                        stroke={hue.hex}
                        strokeWidth="2.5"
                        className={isPulse ? "pulse-flash-ring" : undefined}
                      />
                    )}

                    {isSelected && (
                      <circle
                        r={radius + 6}
                        fill={hue.hex}
                        fillOpacity="0.14"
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
                        fill={isRoot ? "var(--color-action-primary)" : "var(--color-surface)"}
                        stroke={isSelected || isInLineage ? hue.hex : "var(--color-border-strong)"}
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
                        isSelected
                          ? "var(--color-text-primary)"
                          : "var(--color-text-secondary)"
                      }
                    >
                      {label}
                    </text>
                  </g>
                );
              })}
            </g>

            {/* Layer 4: Selected node tooltip */}
            {selectedNode &&
              isNodeVisible(selectedNode, clusterFilter) &&
              positions[selectedNode.id] &&
              (() => {
                const privacyMasked = isVpPrivacyMasked(
                  adapter,
                  adapter.id,
                  selectedNode,
                  vpPrivacyMode,
                );
                const title = privacyMasked
                  ? `Masked Unit (${selectedNode.code})`
                  : selectedNode.name;
                const tooltipW = clamp(40 + title.length * 6.2, 154, 236);
                const pos = positions[selectedNode.id];
                const x = clamp(pos.x - tooltipW / 2, 14, SVG_W - tooltipW - 14);
                const y = pos.y < 112 ? pos.y + 32 : pos.y - 74;
                return (
                  <g transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`} filter="url(#tooltipShadow)" pointerEvents="none">
                    <rect width={tooltipW} height="46" rx="10" fill="var(--color-action-primary)" />
                    <circle
                      cx="14"
                      cy="16"
                      r="4"
                      fill={getClusterHue(adapter, selectedNode.clusterId).hex}
                    />
                    <text x="24" y="19" fontSize="11" fontWeight="700" fill="var(--color-surface)">
                      {title.length > 27 ? `${title.slice(0, 26)}…` : title}
                    </text>
                    <text x="14" y="34" fontSize="9.5" fill="var(--color-surface)" fillOpacity="0.75">
                      {selectedNode.role.slice(0, 34)}
                    </text>
                  </g>
                );
              })()}
          </g>
        </svg>

        {/* Status legend */}
        <div className="pointer-events-none absolute bottom-3 left-3 hidden items-center gap-2 sm:flex">
          <div className="flex items-center gap-3 rounded-lg border border-border bg-surface/95 px-2.5 py-1.5 text-[11px] text-text-secondary shadow-sm backdrop-blur-sm">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-action-success" /> Active
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-action-warning" /> Leave / delegated
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-action-danger" /> Alert
            </span>
          </div>
        </div>

        {/* Zoom + fit controls */}
        <div className="absolute bottom-3 right-3 flex items-center gap-0.5 rounded-lg border border-border bg-surface/95 p-1 shadow-sm backdrop-blur-sm">
          <button
            type="button"
            onClick={() => zoomBy(-0.15)}
            aria-label="Zoom out"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-text-secondary hover:bg-surface-muted"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <span className="min-w-[42px] text-center font-mono text-[11px] text-text-secondary">
            {Math.round(camera.scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => zoomBy(0.15)}
            aria-label="Zoom in"
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-text-secondary hover:bg-surface-muted"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <div className="mx-0.5 h-4 w-px bg-border" />
          <button
            type="button"
            onClick={() => selectedNode && centerOnNode(selectedNode.id)}
            aria-label="Center on selected node"
            disabled={!selectedNode}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg text-text-secondary hover:bg-surface-muted disabled:opacity-40"
          >
            <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={resetCamera}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold text-text-secondary hover:bg-surface-muted"
          >
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            Fit
          </button>
        </div>

        {visibleNodes.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-4">
            <div className="rounded-xl border border-border bg-surface/95 px-4 py-3 text-center text-xs text-text-muted shadow-sm backdrop-blur-sm">
              No nodes match this cluster filter.
            </div>
          </div>
        )}
      </div>

      {/* Mobile-accessible directory list */}
      <div className="border-t border-border bg-surface lg:hidden">
        <button
          type="button"
          onClick={() => setShowDirectory((prev) => !prev)}
          aria-expanded={showDirectory}
          className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold text-text-secondary hover:bg-surface-muted sm:px-4"
        >
          <span className="flex items-center gap-2">
            <Users className="h-3.5 w-3.5 text-text-muted" aria-hidden="true" />
            Roster directory
            <span className="rounded-full border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-text-muted">
              {directoryNodes.length}
            </span>
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform ${showDirectory ? "rotate-180" : ""}`}
            aria-hidden="true"
          />
        </button>
        {showDirectory && (
          <div className="max-h-56 overflow-y-auto border-t border-border bg-surface-muted p-2">
            {searchLower && !directory.hasHits && (
              <p className="px-2 pb-1.5 text-[11px] text-text-muted">
                No matching people in this scope — showing all.
              </p>
            )}
            <div className="space-y-1">
              {directoryNodes.slice(0, 200).map((node) => {
                const hue = getClusterHue(adapter, node.clusterId);
                const isSelected = node.id === selectedNodeId;
                const privacyMasked = isVpPrivacyMasked(adapter, adapter.id, node, vpPrivacyMode);
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => selectAndCenter(node.id)}
                    aria-pressed={isSelected}
                    className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                      isSelected
                        ? "border-border-strong bg-surface font-semibold text-text-primary shadow-sm"
                        : "border-transparent text-text-secondary hover:bg-surface"
                    }`}
                  >
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
                      style={{ backgroundColor: hue.hex }}
                    >
                      {node.initials}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs">
                        {privacyMasked ? `Aggregate Unit (${node.code})` : node.name}
                      </span>
                      <span className="block truncate text-[10px] text-text-muted">
                        {node.code} · {node.role}
                      </span>
                    </span>
                    <NodeStatusDot status={node.status} />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

export default SpatialCanvas;
