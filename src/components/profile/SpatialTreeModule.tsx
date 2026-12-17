// src/components/profile/SpatialTreeModule.tsx
"use client";

import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import Link from "next/link";

interface RosterNode {
  id: string;
  initials: string;
  name: string;
  role: string;
  status: string;
  statusTone: "emerald" | "amber" | "rose";
  roleContexts: string[];
  clusterId: "exec" | "acad" | "ops";
  parentId: string | null;
  tier: number;
  code: string;
  scope: string;
  presence: string;
  slots: string[];
  weekRoster: Array<{ day: string; state: string; alert: boolean }>;
  links: Array<{ label: string; route: string; primary: boolean }>;
}

interface SpatialRosterResponse {
  data?: {
    kpis?: { totalActive?: number; onCampus?: number; onDutyToday?: number };
    nodes?: RosterNode[];
  };
}

const MORPH_MS = 1150;
const INTRO_MS = 1150;
const SVG_W = 880;
const SVG_H = 560;

const CLUSTER_THEMES: Record<
  "exec" | "acad" | "ops",
  { stroke: string; label: string }
> = {
  exec: { stroke: "var(--color-action-primary)", label: "Executive & Delegations" },
  acad: { stroke: "var(--color-action-info)", label: "Academic Depts" },
  ops: { stroke: "var(--color-action-warning)", label: "Hostel, Gate & Exam Ops" },
};

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

function tierY(tier: number, maxTier: number): number {
  const top = 74;
  const bottom = SVG_H - 76;
  if (maxTier <= 0) return (top + bottom) / 2;
  return top + (tier / maxTier) * (bottom - top);
}

export function SpatialTreeModule() {
  const [nodes, setNodes] = useState<RosterNode[]>([]);
  const [kpis, setKpis] = useState({ totalActive: 0, onCampus: 0, onDutyToday: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  const [viewMode, setViewMode] = useState<"constellation" | "tree">("constellation");
  const [selectedId, setSelectedId] = useState<string>("");
  const [activeCluster, setActiveCluster] = useState<string>("all");

  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});
  const posRef = useRef<Record<string, { x: number; y: number }>>({});
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setLoading(true);
    setError(null);

    fetch("/api/spatial-roster", { cache: "no-store", signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(`Spatial roster request failed (${r.status})`);
        return (await r.json()) as SpatialRosterResponse;
      })
      .then((j) => {
        if (cancelled) return;
        const fetchedNodes = j?.data?.nodes ?? [];
        const fetchedKpis = j?.data?.kpis;
        setNodes(fetchedNodes);
        setKpis({
          totalActive: fetchedKpis?.totalActive ?? fetchedNodes.length,
          onCampus: fetchedKpis?.onCampus ?? 0,
          onDutyToday: fetchedKpis?.onDutyToday ?? 0,
        });
        setSelectedId((prev) =>
          prev && fetchedNodes.some((n) => n.id === prev) ? prev : (fetchedNodes[0]?.id ?? ""),
        );
      })
      .catch((e) => {
        if (cancelled || controller.signal.aborted) return;
        setNodes([]);
        setError(e instanceof Error ? e.message : "Unable to load spatial roster");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [reloadTick]);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedId) || nodes[0],
    [nodes, selectedId],
  );

  const targetCoords = useMemo(() => {
    const coords: Record<string, { x: number; y: number }> = {};
    if (nodes.length === 0) return coords;
    const cx = SVG_W / 2;
    const cy = SVG_H / 2 + 8;

    if (viewMode === "constellation") {
      const roots = nodes.filter((n) => n.parentId === null);
      roots.forEach((node, idx) => {
        const spread = roots.length > 1 ? 120 : 0;
        coords[node.id] = {
          x: cx + (idx - (roots.length - 1) / 2) * spread,
          y: cy - 90,
        };
      });

      const sectorAngles: Record<"exec" | "acad" | "ops", number> = {
        exec: -Math.PI * 0.72,
        acad: -Math.PI * 0.25,
        ops: Math.PI * 0.3,
      };
      (Object.keys(sectorAngles) as Array<"exec" | "acad" | "ops">).forEach((clusterId) => {
        const group = nodes.filter((n) => n.clusterId === clusterId && n.parentId !== null);
        if (group.length === 0) return;
        group.forEach((node, idx) => {
          const angle =
            sectorAngles[clusterId] +
            (group.length > 1 ? (idx / (group.length - 1) - 0.5) * 1.1 : 0);
          const radius = 175 + (idx % 3) * 24;
          coords[node.id] = {
            x: cx + Math.cos(angle) * radius * 1.25,
            y: cy + Math.sin(angle) * radius * 0.72,
          };
        });
      });
    } else {
      const maxTier = Math.max(0, ...nodes.map((n) => n.tier));
      const tiers = Array.from(new Set(nodes.map((n) => n.tier))).sort((a, b) => a - b);
      tiers.forEach((tier) => {
        const row = nodes.filter((n) => n.tier === tier);
        const padX = row.length === 1 ? SVG_W / 2 : 56;
        const usable = SVG_W - padX * 2;
        const y = tierY(tier, maxTier);
        row.forEach((node, idx) => {
          const x = row.length === 1 ? SVG_W / 2 : padX + (idx / (row.length - 1)) * usable;
          const stagger = row.length >= 7 && idx % 2 === 1 ? 26 : 0;
          coords[node.id] = { x, y: Math.min(SVG_H - 40, y + stagger) };
        });
      });
    }

    nodes.forEach((n) => {
      if (!coords[n.id]) coords[n.id] = { x: SVG_W / 2, y: SVG_H / 2 };
    });
    return coords;
  }, [nodes, viewMode]);

  useEffect(() => {
    if (nodes.length === 0) return;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (reduced || typeof requestAnimationFrame === "undefined") {
      const next: Record<string, { x: number; y: number }> = {};
      nodes.forEach((n) => {
        next[n.id] = targetCoords[n.id] || { x: SVG_W / 2, y: SVG_H / 2 };
      });
      posRef.current = next;
      setPositions(next);
      return;
    }

    const cx = SVG_W / 2;
    const cy = SVG_H / 2 + 8;
    const isInitial = Object.keys(posRef.current).length === 0;
    const duration = isInitial ? INTRO_MS : MORPH_MS;
    const startMap: Record<string, { x: number; y: number }> = {};

    nodes.forEach((n) => {
      startMap[n.id] = posRef.current[n.id] || { x: cx, y: cy };
    });

    const t0 = performance.now();
    const tick = (now: number) => {
      const k = smoothstep(0, duration, now - t0);
      const next: Record<string, { x: number; y: number }> = {};
      nodes.forEach((n) => {
        const s = startMap[n.id] ?? { x: cx, y: cy };
        const e = targetCoords[n.id] ?? { x: cx, y: cy };
        next[n.id] = {
          x: s.x + (e.x - s.x) * k,
          y: s.y + (e.y - s.y) * k,
        };
      });
      posRef.current = next;
      setPositions(next);
      if (now - t0 < duration) {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [targetCoords, nodes]);

  const focusedSet = useMemo(() => {
    const set = new Set<string>();
    if (!selectedId) return set;
    set.add(selectedId);
    const guard = new Set<string>();
    let curr = nodes.find((n) => n.id === selectedId);
    while (curr && curr.parentId && !guard.has(curr.id)) {
      guard.add(curr.id);
      set.add(curr.parentId);
      curr = nodes.find((n) => n.id === curr?.parentId);
    }
    nodes.forEach((n) => {
      if (n.parentId === selectedId) set.add(n.id);
    });
    return set;
  }, [nodes, selectedId]);

  const retry = useCallback(() => setReloadTick((t) => t + 1), []);

  if (loading) {
    return (
      <div role="status" className="p-6 text-sm text-text-muted">
        Loading live spatial roster…
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="p-6">
        <div className="max-w-md rounded-2xl border border-border bg-surface p-5 shadow-sm">
          <h2 className="text-sm font-bold text-text-primary">Unable to load spatial roster</h2>
          <p className="mt-1 text-xs text-text-muted">{error}</p>
          <button
            type="button"
            onClick={retry}
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-lg bg-action-primary px-4 text-xs font-semibold text-white hover:bg-action-primary-hover"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (nodes.length === 0) {
    return (
      <div role="status" className="p-6">
        <div className="max-w-md rounded-2xl border border-border bg-surface p-5 shadow-sm">
          <h2 className="text-sm font-bold text-text-primary">No roster records</h2>
          <p className="mt-1 text-xs text-text-muted">
            There are no active accounts mapped to the spatial roster right now.
          </p>
          <button
            type="button"
            onClick={retry}
            className="mt-4 inline-flex min-h-11 items-center justify-center rounded-lg border border-border bg-surface-muted px-4 text-xs font-semibold text-text-secondary hover:bg-canvas"
          >
            Refresh
          </button>
        </div>
      </div>
    );
  }

  const onCampusPct =
    kpis.totalActive > 0 ? Math.round((kpis.onCampus / kpis.totalActive) * 100) : 0;

  return (
    <div className="bg-canvas text-text-primary p-3 sm:p-5 lg:p-6 font-sans">
      <div className="max-w-[1440px] mx-auto space-y-4">
        {/* KPI Header */}
        <header className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="rounded-2xl border border-border bg-surface p-4 sm:px-5 flex items-center justify-between gap-4 shadow-sm">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-text-primary">
                  Active Accounts
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-action-success/10 text-action-success border border-action-success/25">
                  {onCampusPct}% on campus
                </span>
              </div>
              <div className="mt-1.5 flex items-baseline gap-3">
                <span className="text-3xl font-bold tracking-tight text-text-primary font-mono">
                  {kpis.totalActive}
                </span>
                <span className="text-xs font-semibold text-text-secondary">Live Roster Engine</span>
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-action-primary/10 border border-action-primary/25 flex items-center justify-center text-action-primary shrink-0">
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-surface p-4 sm:px-5 flex items-center justify-between gap-4 shadow-sm">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-text-primary">
                  On Campus Today
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-action-info/10 text-action-info border border-action-info/25">
                  {kpis.onDutyToday} on duty
                </span>
              </div>
              <div className="mt-1.5 flex items-baseline gap-3">
                <span className="text-3xl font-bold tracking-tight text-text-primary font-mono">
                  {kpis.onCampus}
                </span>
                <span className="text-xs font-semibold text-text-secondary">Live occupancy signal</span>
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-action-info/10 border border-action-info/25 flex items-center justify-center text-action-info shrink-0">
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
            </div>
          </div>
        </header>

        {/* Main Body: Graph + Inspector */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <section className="lg:col-span-7 xl:col-span-8 rounded-2xl border border-border bg-surface flex flex-col overflow-hidden min-h-[520px] shadow-sm">
            {/* Header & Mode Switch */}
            <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveCluster("all")}
                  aria-pressed={activeCluster === "all"}
                  className={`inline-flex min-h-11 items-center px-3 rounded-lg text-xs font-semibold transition-colors ${
                    activeCluster === "all"
                      ? "bg-action-primary text-white border border-action-primary"
                      : "text-text-secondary border border-transparent hover:bg-surface-muted"
                  }`}
                >
                  All Clusters
                </button>
                {(Object.keys(CLUSTER_THEMES) as Array<"exec" | "acad" | "ops">).map((key) => {
                  const theme = CLUSTER_THEMES[key];
                  const active = activeCluster === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setActiveCluster(active ? "all" : key)}
                      aria-pressed={active}
                      className={`inline-flex min-h-11 items-center gap-1.5 px-3 rounded-lg text-xs font-medium transition-colors ${
                        active
                          ? "bg-surface-muted text-text-primary border border-border-strong"
                          : "text-text-secondary border border-transparent hover:bg-surface-muted"
                      }`}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: theme.stroke }}
                      />
                      <span>{theme.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="inline-flex p-0.5 rounded-xl bg-surface-muted border border-border">
                <button
                  type="button"
                  onClick={() => setViewMode("constellation")}
                  aria-pressed={viewMode === "constellation"}
                  className={`inline-flex min-h-11 items-center px-3 rounded-lg text-xs font-semibold transition-all ${
                    viewMode === "constellation"
                      ? "bg-action-primary text-white shadow-sm"
                      : "text-text-secondary hover:text-text-primary"
                  }`}
                >
                  Constellation
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("tree")}
                  aria-pressed={viewMode === "tree"}
                  className={`inline-flex min-h-11 items-center px-3 rounded-lg text-xs font-semibold transition-all ${
                    viewMode === "tree"
                      ? "bg-action-primary text-white shadow-sm"
                      : "text-text-secondary hover:text-text-primary"
                  }`}
                >
                  Org Chart
                </button>
              </div>
            </div>

            {/* SVG Canvas */}
            <div
              className="relative flex-1 bg-canvas overflow-hidden select-none"
              style={{
                backgroundImage: "radial-gradient(var(--color-border) 1px, transparent 1px)",
                backgroundSize: "22px 22px",
              }}
            >
              <svg
                className="w-full h-full block"
                viewBox={`0 0 ${SVG_W} ${SVG_H}`}
                preserveAspectRatio="xMidYMid meet"
                role="img"
                aria-label="Spatial roster diagram"
              >
                <defs>
                  <filter id="nodeGlow" x="-30%" y="-30%" width="160%" height="160%">
                    <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor="currentColor" floodOpacity="0.35" />
                  </filter>
                </defs>

                {viewMode === "constellation" && (
                  <g pointerEvents="none">
                    <circle cx={SVG_W / 2} cy={SVG_H / 2 + 8} r="125" fill="none" stroke="var(--color-border)" strokeDasharray="4 5" strokeOpacity="0.8" />
                    <circle cx={SVG_W / 2} cy={SVG_H / 2 + 8} r="205" fill="none" stroke="var(--color-border)" strokeDasharray="4 5" strokeOpacity="0.6" />
                  </g>
                )}

                {/* Reporting Edges */}
                <g pointerEvents="none">
                  {nodes.map((node) => {
                    if (!node.parentId) return null;
                    const parentNode = nodes.find((n) => n.id === node.parentId);
                    if (parentNode && activeCluster !== "all" && parentNode.clusterId !== activeCluster) {
                      return null;
                    }
                    const p1 = positions[node.parentId];
                    const p2 = positions[node.id];
                    if (!p1 || !p2) return null;

                    const match = activeCluster === "all" || node.clusterId === activeCluster;
                    const isLine = focusedSet.has(node.id) && focusedSet.has(node.parentId);
                    const theme = CLUSTER_THEMES[node.clusterId] || CLUSTER_THEMES.exec;
                    const midY = (p1.y + p2.y) / 2;
                    const d =
                      viewMode === "tree"
                        ? `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} C ${p1.x.toFixed(1)} ${midY.toFixed(
                            1,
                          )}, ${p2.x.toFixed(1)} ${midY.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`
                        : `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q ${((p1.x + p2.x) / 2).toFixed(
                            1,
                          )} ${((p1.y + p2.y) / 2 - 14).toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;

                    return (
                      <path
                        key={`e-${node.id}`}
                        d={d}
                        fill="none"
                        stroke={isLine ? theme.stroke : "var(--color-border-strong)"}
                        strokeWidth={isLine ? 2.6 : 1.5}
                        strokeOpacity={!match ? 0.2 : isLine ? 0.95 : 0.4}
                      />
                    );
                  })}
                </g>

                {/* Nodes */}
                <g>
                  {nodes.map((node) => {
                    const pos = positions[node.id];
                    if (!pos) return null;
                    const theme = CLUSTER_THEMES[node.clusterId] || CLUSTER_THEMES.exec;
                    const isSelected = node.id === selectedId;
                    const isFocused = focusedSet.has(node.id);
                    const match = activeCluster === "all" || node.clusterId === activeCluster;
                    const opacity = !match ? 0.25 : isFocused ? 1 : 0.55;
                    const r = 20;

                    return (
                      <g
                        key={node.id}
                        className="spatial-node cursor-pointer"
                        opacity={opacity}
                        transform={`translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)})`}
                        onClick={() => setSelectedId(node.id)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedId(node.id);
                          }
                        }}
                        role="button"
                        tabIndex={0}
                        aria-label={`${node.name} — ${node.role}`}
                        filter={isSelected ? "url(#nodeGlow)" : undefined}
                      >
                        {isSelected && (
                          <circle
                            r={r + 6}
                            fill="none"
                            stroke="var(--color-focus-ring)"
                            strokeWidth="2"
                            strokeDasharray="3 2"
                          />
                        )}
                        <circle
                          r={r}
                          fill="var(--color-surface)"
                          stroke={isSelected ? "var(--color-focus-ring)" : theme.stroke}
                          strokeWidth={isSelected ? 3 : 2}
                        />
                        <circle r={r - 4} fill={theme.stroke} fillOpacity="0.14" />
                        <text
                          y="1"
                          textAnchor="middle"
                          dominantBaseline="central"
                          fontSize="10"
                          fontWeight="700"
                          fontFamily="JetBrains Mono, monospace"
                          fill="var(--color-text-primary)"
                        >
                          {node.initials}
                        </text>
                        <text
                          y={r + 14}
                          textAnchor="middle"
                          fontSize="9"
                          fontWeight={isSelected ? "700" : "500"}
                          fill="var(--color-text-secondary)"
                        >
                          {node.code}
                        </text>
                      </g>
                    );
                  })}
                </g>
              </svg>
            </div>
          </section>

          {/* Right-hand Contextual Inspector */}
          {selectedNode && (
            <aside className="lg:col-span-5 xl:col-span-4 rounded-2xl border border-border bg-surface p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-sm">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-action-primary/10 border border-action-primary/25 flex items-center justify-center text-sm font-bold font-mono text-action-primary shrink-0">
                      {selectedNode.initials}
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-text-primary truncate">{selectedNode.name}</h2>
                      <p className="text-xs font-semibold text-text-secondary truncate">{selectedNode.role}</p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 ${
                      selectedNode.statusTone === "emerald"
                        ? "bg-action-success/10 text-action-success border-action-success/25"
                        : selectedNode.statusTone === "rose"
                          ? "bg-action-danger/10 text-action-danger border-action-danger/25"
                          : "bg-action-warning/10 text-action-warning border-action-warning/25"
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        selectedNode.statusTone === "emerald"
                          ? "bg-action-success"
                          : selectedNode.statusTone === "rose"
                            ? "bg-action-danger"
                            : "bg-action-warning"
                      }`}
                    />
                    {selectedNode.status}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {selectedNode.roleContexts.map((badge, i) => (
                    <span
                      key={i}
                      className={`px-2.5 py-0.5 rounded-lg text-[11px] font-medium border ${
                        i % 2 === 0
                          ? "bg-action-info/10 text-action-info border-action-info/25"
                          : "bg-surface-muted text-text-secondary border-border"
                      }`}
                    >
                      {badge}
                    </span>
                  ))}
                </div>

                <div className="rounded-xl border border-border bg-surface-muted p-3.5 space-y-3">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                      Employee / Code
                    </div>
                    <div className="text-xs font-mono font-bold text-text-primary mt-0.5">
                      {selectedNode.code}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                      Operational Scope
                    </div>
                    <div className="text-xs font-semibold text-text-primary mt-0.5">{selectedNode.scope}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                      Live Presence Signal
                    </div>
                    <div className="text-xs font-bold text-action-success mt-0.5">{selectedNode.presence}</div>
                  </div>
                </div>

                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted mb-2">
                    Today&apos;s duty slots
                  </div>
                  {selectedNode.slots.length === 0 ? (
                    <p className="text-xs text-text-muted">No duty shifts scheduled today.</p>
                  ) : (
                    <div className="space-y-2">
                      {selectedNode.slots.map((slot, idx) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-border bg-surface-muted px-3 py-2 text-xs font-semibold text-text-primary flex items-center gap-2.5"
                        >
                          <span className="w-2 h-2 rounded-full bg-action-info shrink-0" />
                          <span>{slot}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted mb-2">
                    Weekly duty roster
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {selectedNode.weekRoster.map((entry) => {
                      const isNeutral = !entry.state || entry.state === "—";
                      return (
                        <div
                          key={entry.day}
                          className="p-1 rounded-lg border border-border bg-surface-muted text-center"
                        >
                          <div className="text-[9px] font-semibold text-text-muted">{entry.day}</div>
                          <div
                            className={`mt-1 text-[9px] font-mono font-bold px-0.5 py-0.5 rounded truncate ${
                              isNeutral
                                ? "bg-surface text-text-muted"
                                : entry.alert
                                  ? "bg-action-warning/10 text-action-warning"
                                  : "bg-action-success/10 text-action-success"
                            }`}
                            title={entry.state}
                          >
                            {entry.state}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-border space-y-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-text-muted">
                  Roster &amp; profile links
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {selectedNode.links.map((lnk) => (
                    <Link
                      key={lnk.label}
                      href={lnk.route}
                      className={`min-h-11 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
                        lnk.primary
                          ? "bg-action-primary text-white shadow-sm hover:bg-action-primary-hover"
                          : "bg-surface-muted hover:bg-canvas text-text-primary border border-border"
                      }`}
                    >
                      <span>{lnk.label}</span>
                    </Link>
                  ))}
                </div>
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
