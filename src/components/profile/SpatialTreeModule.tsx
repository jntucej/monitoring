// src/components/profile/SpatialTreeModule.tsx
"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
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

const MORPH_MS = 1150;
const INTRO_MS = 1150;
const SVG_W = 880;
const SVG_H = 560;

const CLUSTER_THEMES = {
  exec: { hex: "#818CF8", fill: "rgba(129, 140, 248, 0.18)", label: "Executive & Delegations" },
  acad: { hex: "#A78BFA", fill: "rgba(167, 139, 250, 0.18)", label: "Academic Depts" },
  ops:  { hex: "#6366F1", fill: "rgba(99, 102, 241, 0.18)",  label: "Hostel, Gate & Exam Ops" },
};

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function SpatialTreeModule() {
  const [nodes, setNodes] = useState<RosterNode[]>([]);
  const [kpis, setKpis] = useState({ totalActive: 312, uncovered: 3 });
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<"constellation" | "tree">("constellation");
  const [selectedId, setSelectedId] = useState<string>("");
  const [activeCluster, setActiveCluster] = useState<string>("all");
  const [linkFeedback, setLinkFeedback] = useState<string | null>(null);

  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});
  const posRef = useRef<Record<string, { x: number; y: number }>>({});
  const rafRef = useRef<number | null>(null);

  // Fetch live nodes from /api/spatial-roster backend endpoint
  useEffect(() => {
    let cancelled = false;
    fetch("/api/spatial-roster", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (cancelled) return;
        const fetchedNodes: RosterNode[] = j?.data?.nodes ?? [];
        if (fetchedNodes.length > 0) {
          setNodes(fetchedNodes);
          setKpis(j?.data?.kpis ?? { totalActive: fetchedNodes.length, uncovered: 3 });
          setSelectedId(fetchedNodes[0].id);
        }
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedId) || nodes[0],
    [nodes, selectedId],
  );

  const targetCoords = useMemo(() => {
    const coords: Record<string, { x: number; y: number }> = {};
    const cx = SVG_W / 2;
    const cy = SVG_H / 2 + 12;

    if (nodes.length === 0) return coords;

    if (viewMode === "constellation") {
      const root = nodes[0];
      if (root) coords[root.id] = { x: cx, y: cy - 16 };
      const second = nodes[1];
      if (second) coords[second.id] = { x: cx + 115, y: cy - 32 };

      const sectors = [
        { id: "acad", angle: -Math.PI * 0.78, radius: 175 },
        { id: "ops",  angle: Math.PI * 0.22,  radius: 185 },
        { id: "exec", angle: Math.PI * 0.85,  radius: 155 },
      ];

      sectors.forEach((sec) => {
        const group = nodes.filter(
          (n) => n.clusterId === sec.id && n.id !== root?.id && n.id !== second?.id,
        );
        group.forEach((node, idx) => {
          const spread = group.length > 1 ? 0.68 : 0;
          const a =
            sec.angle +
            (group.length === 1 ? 0 : (idx / (group.length - 1) - 0.5) * spread);
          const r = sec.radius + (idx % 2) * 24;
          coords[node.id] = {
            x: cx + Math.cos(a) * r,
            y: cy + Math.sin(a) * r,
          };
        });
      });
    } else {
      const tier0 = nodes.filter((n) => n.tier === 0);
      const tier1 = nodes.filter((n) => n.tier === 1);
      const tier2 = nodes.filter((n) => n.tier >= 2);

      tier0.forEach((n, i) => { coords[n.id] = { x: SVG_W / 2 + i * 80 - 40, y: 74 }; });
      tier1.forEach((n, i) => {
        const x = SVG_W / 2 + (i - (tier1.length - 1) / 2) * 160;
        coords[n.id] = { x, y: 215 };
      });
      const padX = 64;
      const usable = SVG_W - padX * 2;
      tier2.forEach((node, idx) => {
        coords[node.id] = {
          x: padX + (idx / Math.max(tier2.length - 1, 1)) * usable,
          y: 390 + (idx % 2 === 1 ? 26 : 0),
        };
      });
    }

    return coords;
  }, [nodes, viewMode]);

  useEffect(() => {
    if (nodes.length === 0) return;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);

    const cx = SVG_W / 2;
    const cy = SVG_H / 2 + 12;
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
        const s = startMap[n.id]!;
        const e = targetCoords[n.id] || { x: cx, y: cy };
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
    const set = new Set([selectedId]);
    let curr = nodes.find((n) => n.id === selectedId);
    while (curr && curr.parentId) {
      const pId = curr.parentId;
      set.add(pId);
      curr = nodes.find((n) => n.id === pId);
    }
    nodes.forEach((n) => {
      if (n.parentId === selectedId) set.add(n.id);
    });
    return set;
  }, [nodes, selectedId]);

  const triggerLink = (lnk: { label: string; route: string }) => {
    setLinkFeedback(`${lnk.label} → ${lnk.route}`);
    setTimeout(() => setLinkFeedback(null), 2600);
  };

  if (loading) {
    return <div className="p-8 text-sm text-text-muted">Loading live spatial roster from backend…</div>;
  }

  return (
    <div className="min-h-screen bg-bg-base text-text-primary p-3 sm:p-5 lg:p-6 font-sans">
      <div className="max-w-[1440px] mx-auto space-y-4">
        {/* KPI Header */}
        <header className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="rounded-2xl border border-border bg-bg-elevated p-4 sm:px-5 flex items-center justify-between gap-4 shadow-sm">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-text-primary">Active Campus Staff</span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">+94.2% present</span>
              </div>
              <div className="mt-1.5 flex items-baseline gap-3">
                <span className="text-3xl font-bold tracking-tight text-text-primary font-mono">{kpis.totalActive}</span>
                <span className="text-xs font-semibold text-text-primary">Live Roster Engine</span>
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-action-primary/15 border border-action-primary/30 flex items-center justify-center text-action-primary shrink-0">
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
            </div>
          </div>

          <div className="rounded-2xl border border-border bg-bg-elevated p-4 sm:px-5 flex items-center justify-between gap-4 shadow-sm">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-text-primary">On-Leave / Uncovered</span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">{kpis.uncovered} sub pending</span>
              </div>
              <div className="mt-1.5 flex items-baseline gap-3">
                <span className="text-3xl font-bold tracking-tight text-text-primary font-mono">{kpis.uncovered} sub pending</span>
                <span className="text-xs font-semibold text-text-primary">Click nodes to inspect</span>
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-600 dark:text-amber-300 shrink-0">
              <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" /></svg>
            </div>
          </div>
        </header>

        {/* Main Body: Graph + Inspector */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          <section className="lg:col-span-7 xl:col-span-8 rounded-2xl border border-border bg-bg-elevated flex flex-col overflow-hidden min-h-[520px] shadow-sm">
            {/* Header & Mode Switch */}
            <div className="px-4 py-3 border-b border-border flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveCluster("all")}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${activeCluster === "all" ? "bg-action-primary/15 text-action-primary border border-action-primary/30" : "text-text-primary hover:text-action-primary"}`}
                >
                  All Clusters
                </button>
                {Object.entries(CLUSTER_THEMES).map(([key, theme]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setActiveCluster(activeCluster === key ? "all" : key)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${activeCluster === key ? "bg-bg-sunken text-text-primary border border-border" : "text-text-primary hover:text-action-primary"}`}
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: theme.hex }} />
                    <span>{theme.label}</span>
                  </button>
                ))}
              </div>

              <div className="inline-flex p-0.5 rounded-xl bg-bg-sunken border border-border">
                <button
                  type="button"
                  onClick={() => setViewMode("constellation")}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${viewMode === "constellation" ? "bg-action-primary text-white shadow-sm" : "text-text-primary hover:text-action-primary"}`}
                >
                  Constellation
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("tree")}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${viewMode === "tree" ? "bg-violet-600 text-white shadow-sm" : "text-text-primary hover:text-action-primary"}`}
                >
                  Org Chart
                </button>
              </div>
            </div>

            {/* SVG Canvas */}
            <div
              className="relative flex-1 bg-bg-base overflow-hidden select-none"
              style={{ backgroundImage: "radial-gradient(var(--border) 1px, transparent 1px)", backgroundSize: "22px 22px" }}
            >
              <svg className="w-full h-full block" viewBox={`0 0 ${SVG_W} ${SVG_H}`} preserveAspectRatio="xMidYMid meet">
                <defs>
                  <filter id="nodeGlow" x="-30%" y="-30%" width="160%" height="160%">
                    <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor="#4F46E5" floodOpacity="0.35" />
                  </filter>
                </defs>

                {viewMode === "constellation" && (
                  <g pointerEvents="none">
                    <circle cx={SVG_W / 2} cy={SVG_H / 2 + 12} r="125" fill="none" stroke="var(--border)" strokeDasharray="4 5" strokeOpacity="0.8" />
                    <circle cx={SVG_W / 2} cy={SVG_H / 2 + 12} r="205" fill="none" stroke="var(--border)" strokeDasharray="4 5" strokeOpacity="0.6" />
                  </g>
                )}

                {/* Reporting Edges */}
                <g>
                  {nodes.map((node) => {
                    if (!node.parentId) return null;
                    const p1 = positions[node.parentId];
                    const p2 = positions[node.id];
                    if (!p1 || !p2) return null;

                    const match = activeCluster === "all" || node.clusterId === activeCluster;
                    const isLine = focusedSet.has(node.id) && focusedSet.has(node.parentId);
                    const theme = CLUSTER_THEMES[node.clusterId] || CLUSTER_THEMES.exec;
                    const midY = (p1.y + p2.y) / 2;
                    const d = viewMode === "tree"
                      ? `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} C ${p1.x.toFixed(1)} ${midY.toFixed(1)}, ${p2.x.toFixed(1)} ${midY.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`
                      : `M ${p1.x.toFixed(1)} ${p1.y.toFixed(1)} Q ${((p1.x + p2.x) / 2).toFixed(1)} ${((p1.y + p2.y) / 2 - 14).toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;

                    return <path key={`e-${node.id}`} d={d} fill="none" stroke={isLine ? theme.hex : "var(--border)"} strokeWidth={isLine ? 2.6 : 1.5} strokeOpacity={!match ? 0.2 : isLine ? 0.95 : 0.4} />;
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
                        className="cursor-pointer transition-transform hover:scale-105"
                        opacity={opacity}
                        transform={`translate(${pos.x.toFixed(1)}, ${pos.y.toFixed(1)})`}
                        onClick={() => setSelectedId(node.id)}
                        filter={isSelected ? "url(#nodeGlow)" : undefined}
                      >
                        {isSelected && <circle r={r + 6} fill="none" stroke="var(--action-primary)" strokeWidth="2" strokeDasharray="3 2" />}
                        <circle r={r} fill="var(--bg-elevated)" stroke={isSelected ? "#8B5CF6" : theme.hex} strokeWidth={isSelected ? 3 : 2} />
                        <circle r={r - 4} fill={theme.fill} />
                        <text y="1" textAnchor="middle" dominantBaseline="central" fontSize="10" fontWeight="700" fontFamily="JetBrains Mono, monospace" fill="var(--text-primary)">{node.initials}</text>
                        <text y={r + 14} textAnchor="middle" fontSize="9" fontWeight={isSelected ? "700" : "500"} fill="var(--text-primary)">{node.code}</text>
                      </g>
                    );
                  })}
                </g>
              </svg>
            </div>
          </section>

          {/* Right-hand Contextual Inspector */}
          {selectedNode && (
            <aside className="lg:col-span-5 xl:col-span-4 rounded-2xl border border-border bg-bg-elevated p-4 sm:p-5 flex flex-col justify-between gap-4 shadow-sm">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-action-primary/10 border border-action-primary/30 flex items-center justify-center text-sm font-bold font-mono text-action-primary shrink-0">
                      {selectedNode.initials}
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base font-bold text-text-primary truncate">{selectedNode.name}</h2>
                      <p className="text-xs font-semibold text-text-primary truncate">{selectedNode.role}</p>
                    </div>
                  </div>
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border shrink-0 ${selectedNode.statusTone === "emerald" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30" : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30"}`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${selectedNode.statusTone === "emerald" ? "bg-emerald-500" : "bg-amber-500"}`} />
                    {selectedNode.status}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {selectedNode.roleContexts.map((badge, i) => (
                    <span key={i} className={`px-2.5 py-0.5 rounded-lg text-[11px] font-medium border ${i % 2 === 0 ? "bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border-indigo-500/30" : "bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/30"}`}>
                      {badge}
                    </span>
                  ))}
                </div>

                <div className="rounded-xl border border-border bg-bg-sunken p-3.5 space-y-3">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-text-primary">EMPLOYEE / CODE</div>
                    <div className="text-xs font-mono font-bold text-text-primary mt-0.5">{selectedNode.code}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-text-primary">OPERATIONAL SCOPE</div>
                    <div className="text-xs font-semibold text-text-primary mt-0.5">{selectedNode.scope}</div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-text-primary">LIVE PRESENCE SIGNAL</div>
                    <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">{selectedNode.presence}</div>
                  </div>
                </div>

                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-text-primary mb-2">ASSIGNED DUTY SLOTS</div>
                  <div className="space-y-2">
                    {selectedNode.slots.map((slot, idx) => (
                      <div key={idx} className="rounded-xl border border-border bg-bg-sunken px-3 py-2 text-xs font-semibold text-text-primary flex items-center gap-2.5">
                        <span className="w-2 h-2 rounded-full bg-action-primary shrink-0" />
                        <span>{slot}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-border space-y-2.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-text-primary">BIDIRECTIONAL ROSTER &amp; PROFILE LINKS</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {selectedNode.links.map((lnk) => (
                    <Link
                      key={lnk.label}
                      href={lnk.route}
                      className={`px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${lnk.primary ? "bg-action-primary text-white shadow-sm hover:opacity-90" : "bg-bg-sunken hover:bg-bg-base text-text-primary border border-border font-semibold"}`}
                    >
                      <span>{lnk.label}</span>
                    </Link>
                  ))}
                </div>
                {linkFeedback && (
                  <div className="px-3 py-2 rounded-xl bg-violet-500/15 border border-violet-500/30 text-[11px] font-mono font-semibold text-violet-800 dark:text-violet-200 text-center">
                    {linkFeedback}
                  </div>
                )}
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
