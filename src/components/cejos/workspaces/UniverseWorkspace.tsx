"use client";

import { useState, useCallback, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import {
  ZoomIn,
  ZoomOut,
  Maximize,
  RotateCcw,
  Search,
  Cpu,
  Users,
  Terminal,
  Wrench,
  Play,
  Brain,
  Network,
  Filter,
  X,
  DoorOpen,
} from "lucide-react";
import { cejosAdapter } from "@/lib/cejos/api";
import type {
  UniverseNode,
  UniverseEdge,
  ObjectRef,
  Agent,
} from "@/lib/cejos/contracts";
import {
  CejosSpinner,
  ErrorNotice,
  MockNotice,
} from "@/components/cejos/common/Feedback";

// ── Node type visual semantics ────────────────────────────────────
const nodeVisuals: Record<
  ObjectRef["kind"],
  { shape: string; color: string; size: number; icon: any }
> = {
  model: { shape: "rounded-full", color: "bg-teal/20 border-teal/40", size: 56, icon: Cpu },
  agent: { shape: "rounded-xl", color: "bg-violet/15 border-violet/30", size: 44, icon: Users },
  worker: { shape: "rounded-lg", color: "bg-blue/15 border-blue/30", size: 36, icon: Terminal },
  tool: { shape: "rounded-md", color: "bg-surface-2 border-border", size: 28, icon: Wrench },
  mission: { shape: "rounded-full", color: "bg-amber/15 border-amber/30", size: 48, icon: Play },
  memory: { shape: "rounded-lg", color: "bg-emerald/15 border-emerald/30", size: 36, icon: Brain },
  gate: { shape: "rounded", color: "bg-orange/15 border-orange/30", size: 32, icon: DoorOpen },
};

const stateColors: Record<string, string> = {
  active: "bg-emerald",
  running: "bg-emerald",
  idle: "bg-muted",
  completed: "bg-teal",
  degraded: "bg-amber",
  failed: "bg-rose",
  executing: "bg-teal",
  available: "bg-muted",
};

// ── Filter state ──────────────────────────────────────────────────
type FilterKind = ObjectRef["kind"] | "all";

export default function UniversePage() {
  const [nodes, setNodes] = useState<UniverseNode[]>([]);
  const [edges, setEdges] = useState<UniverseEdge[]>([]);
  const [agents, setAgents] = useState<Agent[]>([]);
  const [selectedNode, setSelectedNode] = useState<UniverseNode | null>(null);
  const [filter, setFilter] = useState<FilterKind>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);

  // Pan & zoom state
  const [transform, setTransform] = useState({ x: 0, y: 0, scale: 1 });
  const dragRef = useRef({ dragging: false, startX: 0, startY: 0, ox: 0, oy: 0 });

  const canvasRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [snap, agentList] = await Promise.all([
        cejosAdapter.getUniverse(),
        cejosAdapter.listAgents().catch(() => []),
      ]);
      setNodes(snap.nodes);
      setEdges(snap.edges);
      setAgents(agentList);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Filtered + searched nodes
  const visibleNodes = useMemo(() => {
    let result = filter === "all" ? nodes : nodes.filter((n) => n.ref.kind === filter);
    if (search.trim()) {
      const s = search.toLowerCase();
      result = result.filter(
        (n) =>
          n.ref.label.toLowerCase().includes(s) ||
          n.ref.kind.toLowerCase().includes(s)
      );
    }
    return result;
  }, [nodes, filter, search]);

  const visibleEdgeIds = useMemo(() => {
    const ids = new Set(visibleNodes.map((n) => n.id));
    return edges.filter((e) => ids.has(e.sourceId) && ids.has(e.targetId));
  }, [edges, visibleNodes]);

  // Pan handlers
  const onPointerDown = useCallback(
    (e: React.PointerEvent) => {
      if ((e.target as HTMLElement).closest("[data-node]")) return;
      dragRef.current = {
        dragging: true,
        startX: e.clientX,
        startY: e.clientY,
        ox: transform.x,
        oy: transform.y,
      };
      (e.target as HTMLElement).setPointerCapture(e.pointerId);
    },
    [transform]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      if (!dragRef.current.dragging) return;
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      setTransform((t) => ({
        ...t,
        x: dragRef.current.ox + dx,
        y: dragRef.current.oy + dy,
      }));
    },
    []
  );

  const onPointerUp = useCallback(() => {
    dragRef.current.dragging = false;
  }, []);

  const zoom = (delta: number) =>
    setTransform((t) => ({ ...t, scale: Math.max(0.4, Math.min(2.5, t.scale + delta)) }));

  const resetView = () => setTransform({ x: 0, y: 0, scale: 1 });

  const selectNode = (node: UniverseNode) => {
    setSelectedNode(node);
  };

  // Edge rendering helper
  const getNodePos = (id: string) => {
    const node = nodes.find((n) => n.id === id);
    if (!node?.position) return null;
    return { x: node.position.x, y: node.position.y };
  };

  if (error) {
    return (
      <div className="flex-1 overflow-y-auto p-5">
        <ErrorNotice error={error} onRetry={() => void load()} />
      </div>
    );
  }

  return (
    <div className="flex h-full">
      {cejosAdapter.mode === "mock" && (
        <div className="pointer-events-none absolute top-5 left-1/2 -translate-x-1/2 z-20">
          <MockNotice>
            Universe snapshot from the mock fixture. In live mode the universe
            and worker/tool inventories are not exposed by the backend yet.
          </MockNotice>
        </div>
      )}
      {/* ── Center: Spatial Canvas ── */}
      <div
        ref={canvasRef}
        className="flex-1 relative overflow-hidden bg-background cursor-grab active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={onPointerUp}
      >
        {/* Grid background */}
        <div className="absolute inset-0 opacity-40 pointer-events-none">
          <div
            className="w-full h-full"
            style={{
              backgroundImage:
                "radial-gradient(circle, rgba(255,255,255,0.04) 1px, transparent 1px)",
              backgroundSize: "32px 32px",
            }}
          />
        </div>

        {/* Transformable layer */}
        <div
          className="absolute inset-0"
          style={{
            transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
            transformOrigin: "center center",
          }}
        >
          {/* Edges */}
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none"
            style={{ width: "100%", height: "100%" }}
          >
            {visibleEdgeIds.map((edge) => {
              const from = getNodePos(edge.sourceId);
              const to = getNodePos(edge.targetId);
              if (!from || !to) return null;
              const mx = (from.x + to.x) / 2;
              const my = (from.y + to.y) / 2 - 4;

              return (
                <g key={edge.id}>
                  <line
                    x1={`${from.x}%`}
                    y1={`${from.y}%`}
                    x2={`${to.x}%`}
                    y2={`${to.y}%`}
                    stroke="var(--teal)"
                    strokeWidth="1.5"
                    opacity="0.25"
                  />
                  <text
                    x={`${mx}%`}
                    y={`${my}%`}
                    fill="var(--muted)"
                    fontSize="8"
                    textAnchor="middle"
                    opacity="0.6"
                  >
                    {edge.relationship}
                  </text>
                </g>
              );
            })}
          </svg>

          {/* Nodes */}
          {visibleNodes.map((node) => {
            const visual = nodeVisuals[node.ref.kind];
            const Icon = visual.icon;
            const stateColor = stateColors[node.state] ?? "bg-muted";
            const isSelected = selectedNode?.id === node.id;
            const pos = node.position;
            if (!pos) return null;

            return (
              <button
                key={node.id}
                data-node
                onClick={(e) => {
                  e.stopPropagation();
                  selectNode(node);
                }}
                onDoubleClick={() => {}}
                className="absolute -translate-x-1/2 -translate-y-1/2 group"
                style={{
                  left: `${pos.x}%`,
                  top: `${pos.y}%`,
                }}
              >
                <div
                  className={`relative flex flex-col items-center gap-1.5 transition-all ${
                    isSelected ? "scale-110" : "group-hover:scale-105"
                  }`}
                >
                  {/* Glow ring for selected */}
                  {isSelected && (
                    <div className="absolute -inset-2 rounded-full bg-teal/10 blur-md" />
                  )}

                  {/* Node body */}
                  <div
                    className={`flex items-center justify-center ${visual.shape} ${visual.color} border-2 transition-colors ${
                      isSelected
                        ? "border-teal shadow-lg shadow-teal/20"
                        : "border-current group-hover:border-teal/40"
                    }`}
                    style={{ width: visual.size, height: visual.size }}
                  >
                    <Icon
                      className={
                        node.ref.kind === "model"
                          ? "size-5 text-teal"
                          : node.ref.kind === "agent"
                            ? "size-4 text-violet"
                            : node.ref.kind === "worker"
                              ? "size-3.5 text-blue"
                              : node.ref.kind === "mission"
                                ? "size-4 text-amber"
                                : "size-3.5 text-muted"
                      }
                    />
                  </div>

                  {/* Status dot */}
                  <div
                    className={`absolute -top-1 -right-1 size-2.5 rounded-full ${stateColor} ${
                      node.state === "running" || node.state === "active"
                        ? "animate-pulse-dot"
                        : ""
                    } ring-2 ring-background`}
                  />

                  {/* Label */}
                  <span
                    className={`text-[10px] font-medium whitespace-nowrap px-1.5 py-0.5 rounded ${
                      isSelected
                        ? "bg-teal/20 text-teal"
                        : "text-foreground/70 group-hover:text-foreground"
                    }`}
                  >
                    {node.ref.label}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* ── Canvas controls (top-right) ── */}
        <div className="absolute top-4 right-4 flex flex-col gap-1.5">
          <button
            onClick={() => zoom(0.2)}
            className="rounded-md bg-surface border border-border p-2 text-muted hover:text-foreground hover:border-border-hover transition-colors"
            title="Zoom in"
          >
            <ZoomIn className="size-3.5" />
          </button>
          <button
            onClick={() => zoom(-0.2)}
            className="rounded-md bg-surface border border-border p-2 text-muted hover:text-foreground hover:border-border-hover transition-colors"
            title="Zoom out"
          >
            <ZoomOut className="size-3.5" />
          </button>
          <button
            onClick={resetView}
            className="rounded-md bg-surface border border-border p-2 text-muted hover:text-foreground hover:border-border-hover transition-colors"
            title="Reset view"
          >
            <RotateCcw className="size-3.5" />
          </button>
          <button
            className="rounded-md bg-surface border border-border p-2 text-muted hover:text-foreground hover:border-border-hover transition-colors"
            title="Fit to screen"
          >
            <Maximize className="size-3.5" />
          </button>
        </div>

        {/* ── Filter bar (top-left) ── */}
        <div className="absolute top-4 left-4 space-y-2 max-w-[220px]">
          {/* Search */}
          <div className="flex items-center gap-2 rounded-md bg-surface/90 backdrop-blur border border-border px-3 py-2">
            <Search className="size-3.5 text-muted shrink-0" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Focus node…"
              className="w-full bg-transparent text-xs text-foreground placeholder:text-muted outline-none"
            />
            {search && (
              <button onClick={() => setSearch("")}>
                <X className="size-3 text-muted" />
              </button>
            )}
          </div>

          {/* Filters */}
          <div className="flex flex-wrap gap-1">
            {(["all", "model", "agent", "worker", "tool", "mission", "memory"] as FilterKind[]).map(
              (f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  className={`rounded-full px-2.5 py-1 text-[10px] font-medium transition-colors ${
                    filter === f
                      ? "bg-teal/20 text-teal border border-teal/30"
                      : "bg-surface/80 text-muted border border-border hover:text-foreground"
                  }`}
                >
                  {f === "all" ? "All" : f.charAt(0).toUpperCase() + f.slice(1)}
                </button>
              )
            )}
          </div>
        </div>

        {/* ── Legend (bottom-left) ── */}
        <div className="absolute bottom-4 left-4 rounded-lg bg-surface/90 backdrop-blur border border-border px-3 py-2.5">
          <p className="text-[9px] font-medium text-muted uppercase tracking-wider mb-1.5">
            Legend
          </p>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {(Object.keys(nodeVisuals) as ObjectRef["kind"][]).map((kind) => {
              const v = nodeVisuals[kind];
              return (
                <div key={kind} className="flex items-center gap-1.5">
                  <div className={`size-2.5 rounded ${v.shape.replace("rounded-full", "rounded-full").replace("rounded-xl", "rounded-sm").replace("rounded-lg", "rounded").replace("rounded-md", "rounded-sm")} ${v.color.replace("bg-", "bg-")}`} />
                  <span className="text-[9px] text-muted capitalize">{kind}</span>
                </div>
              );
            })}
          </div>
          <div className="flex items-center gap-2 mt-2 pt-1.5 border-t border-border">
            <span className="size-1.5 rounded-full bg-emerald" />
            <span className="text-[9px] text-muted">active</span>
            <span className="size-1.5 rounded-full bg-amber ml-2" />
            <span className="text-[9px] text-muted">degraded</span>
            <span className="size-1.5 rounded-full bg-rose ml-2" />
            <span className="text-[9px] text-muted">failed</span>
          </div>
        </div>

        {/* ── Hint (bottom-right) ── */}
        <div className="absolute bottom-4 right-4 text-[10px] text-muted bg-surface/80 backdrop-blur rounded-md px-3 py-2 border border-border">
          Click node to inspect · Drag to pan · Scroll toolbar to zoom
        </div>

        {/* Loading state */}
        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-background/50 backdrop-blur-sm">
            <CejosSpinner label="Loading universe…" />
          </div>
        )}
      </div>

      {/* ── Right: Context Inspector ── */}
      <ContextInspector
        node={selectedNode}
        nodes={nodes}
        edges={edges}
        agents={agents}
        onClose={() => setSelectedNode(null)}
      />
    </div>
  );
}

// ── Context Inspector ────────────────────────────────────────────
function ContextInspector({
  node,
  nodes,
  edges,
  agents,
  onClose,
}: {
  node: UniverseNode | null;
  nodes: UniverseNode[];
  edges: UniverseEdge[];
  agents: Agent[];
  onClose: () => void;
}) {
  const [tab, setTab] = useState("Overview");
  const [events, setEvents] = useState<import("@/lib/cejos/contracts").RuntimeEvent[]>([]);
  const [eventsLoading, setEventsLoading] = useState(false);

  // Guard-safe references (node may be null when the inspector is empty).
  const agentData = node
    ? (node.ref.kind === "agent"
        ? agents.find((a) => a.id === node.ref.id) ?? null
        : null)
    : null;
  const relatedMissions = agentData?.assignedMissionIds ?? [];

  // Load events for related missions when the inspector node is selected.
  useEffect(() => {
    let cancelled = false;
    if (!node || relatedMissions.length === 0) {
      setEvents([]);
      return;
    }
    setEventsLoading(true);
    (async () => {
      const results = await Promise.allSettled(
        relatedMissions.map((mid) => cejosAdapter.listMissionEvents(mid))
      );
      if (cancelled) return;
      const merged: import("@/lib/cejos/contracts").RuntimeEvent[] = [];
      for (const r of results) {
        if (r.status === "fulfilled") merged.push(...r.value);
      }
      setEvents(merged);
      setEventsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [node, relatedMissions.length, cejosAdapter]);

  if (!node) {
    return (
      <aside className="w-72 shrink-0 border-l border-border bg-surface hidden lg:flex flex-col">
        <div className="px-4 py-4 border-b border-border">
          <p className="text-[10px] font-medium text-muted uppercase tracking-wider">
            Inspector
          </p>
        </div>
        <div className="flex-1 flex items-center justify-center p-6">
          <div className="text-center">
            <Network className="size-8 text-muted/30 mx-auto mb-3" />
            <p className="text-xs text-muted">
              Select a node to inspect
              <br />
              its state, relationships and actions
            </p>
          </div>
        </div>
      </aside>
    );
  }

  // Find relationships
  const relationships = edges
    .filter((e) => e.sourceId === node.id || e.targetId === node.id)
    .map((e) => {
      const otherId = e.sourceId === node.id ? e.targetId : e.sourceId;
      const other = nodes.find((n) => n.id === otherId);
      return { edge: e, other };
    })
    .filter((r) => r.other);

  const tabs = ["Overview", "Relationships", "Events", "Actions"];

  return (
    <aside className="w-72 shrink-0 border-l border-border bg-surface hidden lg:flex flex-col overflow-hidden">
      {/* Header */}
      <div className="px-4 py-4 border-b border-border shrink-0">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <span
              className={`size-2 rounded-full ${stateColors[node.state] ?? "bg-muted"}`}
            />
            <span className="text-[10px] text-muted uppercase tracking-wider">
              {node.ref.kind}
            </span>
          </div>
          <button
            onClick={onClose}
            className="text-muted hover:text-foreground text-xs"
          >
            <X className="size-3.5" />
          </button>
        </div>
        <h2 className="text-base font-semibold text-foreground truncate">
          {node.ref.label}
        </h2>
        <p className="text-[11px] text-muted mt-0.5">
          {node.state.charAt(0).toUpperCase() + node.state.slice(1)}
        </p>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border shrink-0">
        {tabs.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 px-2 py-2.5 text-[10px] font-medium border-b-2 transition-colors ${
              tab === t
                ? "border-teal text-teal"
                : "border-transparent text-muted hover:text-foreground"
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {tab === "Overview" && (
          <>
            <div>
              <p className="text-[9px] text-muted uppercase tracking-wider mb-1">
                Identity
              </p>
              <div className="rounded-lg bg-background border border-border p-3">
                <p className="text-xs text-foreground font-mono">{node.id}</p>
                <p className="text-[11px] text-muted mt-1">{node.ref.label}</p>
              </div>
            </div>

            {agentData && (
              <>
                <div>
                  <p className="text-[9px] text-muted uppercase tracking-wider mb-1">
                    Type
                  </p>
                  <p className="text-xs text-foreground/80">{agentData.agentType}</p>
                </div>
                <div>
                  <p className="text-[9px] text-muted uppercase tracking-wider mb-1">
                    Description
                  </p>
                  <p className="text-[11px] text-foreground/70">
                    {agentData.description}
                  </p>
                </div>
                <div>
                  <p className="text-[9px] text-muted uppercase tracking-wider mb-1">
                    Capabilities
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {agentData.capabilities.map((c) => (
                      <span
                        key={c}
                        className="rounded-full bg-surface-2 border border-border px-2 py-0.5 text-[9px] text-foreground/70"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="text-[9px] text-muted uppercase tracking-wider mb-1">
                    Model
                  </p>
                  <p className="text-xs font-mono text-foreground/60">
                    {agentData.modelId ?? "—"}
                  </p>
                </div>
              </>
            )}
          </>
        )}

        {tab === "Relationships" && (
          <div className="space-y-2">
            {relationships.length === 0 && (
              <p className="text-xs text-muted">No relationships recorded.</p>
            )}
            {relationships.map(({ edge, other }) => (
              <div
                key={edge.id}
                className="rounded-lg bg-background border border-border p-3"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[10px] font-medium ${
                      edge.sourceId === node.id ? "text-teal" : "text-violet"
                    }`}
                  >
                    {edge.sourceId === node.id ? "→" : "←"}{" "}
                    {other?.ref.label}
                  </span>
                  <span className="text-[9px] text-muted uppercase">
                    {edge.relationship}
                  </span>
                </div>
                {other && (
                  <p className="text-[10px] text-muted mt-1">
                    {other.state.charAt(0).toUpperCase() + other.state.slice(1)} ·{" "}
                    {other.ref.kind}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === "Events" && (
          <div className="space-y-2">
            {eventsLoading && (
              <p className="text-[10px] text-muted">Loading mission events…</p>
            )}
            {!eventsLoading && relatedMissions.length === 0 && (
              <p className="text-xs text-muted">
                No related missions for this object.
              </p>
            )}
            {!eventsLoading && relatedMissions.length > 0 && events.length === 0 && (
              <p className="text-xs text-muted">
                No recorded events for the related missions.
              </p>
            )}
            {events.map((event) => (
              <div key={event.id} className="rounded-lg bg-background border border-border p-3">
                <p className="text-[10px] font-mono text-muted mb-1">
                  {event.missionId}
                </p>
                <p className="text-[11px] text-foreground/80 font-mono">
                  {event.type}
                </p>
                <p className="text-[10px] text-muted mt-0.5">
                  {new Date(event.occurredAt).toLocaleString("en", {
                    hour: "2-digit",
                    minute: "2-digit",
                    month: "short",
                    day: "numeric",
                  })}
                </p>
              </div>
            ))}
          </div>
        )}

        {tab === "Actions" && (
          <div className="space-y-2">
            {node.ref.kind === "mission" && (
              <Link
                href={`/sysadmin/cejos/missions/${encodeURIComponent(node.ref.id)}`}
                className="w-full rounded-md bg-teal/10 border border-teal/20 text-teal text-xs py-2.5 hover:bg-teal/20 transition-colors"
              >
                Open full detail →
              </Link>
            )}
            {node.ref.kind === "agent" && (
              <Link
                href="/sysadmin/cejos/agents"
                className="w-full rounded-md bg-teal/10 border border-teal/20 text-teal text-xs py-2.5 hover:bg-teal/20 transition-colors"
              >
                Open agent registry →
              </Link>
            )}
            {(node.ref.kind === "worker" || node.ref.kind === "tool") && (
              <p className="text-[10px] text-muted px-1">
                Individual worker and tool inspection is not exposed by the
                backend yet.
              </p>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}
