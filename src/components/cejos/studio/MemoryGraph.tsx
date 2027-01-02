"use client";

/**
 * MemoryGraph — the REAL institutional memory graph.
 *
 * Replaces the old Knowledge Graph page's 95+ hardcoded nodes. Every node here
 * comes from GET /api/sysadmin/memory-graph, which reads:
 *   - confirmed_knowledge  → "knowledge" nodes (green)
 *   - campus_knowledge_docs → "document" nodes (blue)
 *   - agent_abstentions    → "gap" nodes (amber, dashed — what we DON'T know)
 *   - agent_traces         → activity feed (right rail)
 *
 * Honesty rules:
 *   - empty database → explicit "no memory recorded yet" state, never fake nodes,
 *   - a failing section → that section shows "unavailable", the rest still render,
 *   - edges are derived from real fields only: shared topic/category between
 *     knowledge and documents, and keyword overlap between a gap query and a
 *     knowledge/document entry. No edges are invented to look busy.
 *   - no localStorage, no fabricated nodes, no demo mode.
 *
 * Layout: responsive — the relationship map lays itself out in three columns
 * on desktop and a single column on small screens, and the node list stays
 * readable beneath it.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Brain,
  BrainCircuit,
  AlertTriangle,
  Activity,
  RefreshCw,
  Search,
  X,
  FileText,
  HelpCircle,
  ChevronDown,
  Clock,
  Network,
} from "lucide-react";
import { studioGet } from "@/lib/studio/studioClient";
import { StudioAssistant } from "@/components/cejos/studio/StudioAssistant";

interface KnowledgeNode {
  id: string;
  topic: string;
  question_pattern: string;
  answer_text: string;
  persona: string;
  source_kind: string;
  created_at: string;
}
interface DocumentNode {
  id: string;
  title: string;
  category: string;
  owner_role: string;
  version: number;
  updated_at: string;
}
interface GapNode {
  id: string;
  query: string;
  abstention_reason: string | null;
  status: string;
  created_at: string;
}
interface ActivityRow {
  lane: string;
  tool_name: string | null;
  tool_status: string | null;
  created_at: string;
}
interface MemoryGraphPayload {
  knowledge: KnowledgeNode[];
  documents: DocumentNode[];
  gaps: GapNode[];
  activity: ActivityRow[];
  /** Durable typed relationships (Workstream A) — empty when none recorded. */
  edges?: Array<{
    id: string;
    source: { kind: string; id: string };
    target: { kind: string; id: string };
    relationship: string;
    evidence: "verified" | "source-derived" | "keyword" | "inferred";
    provenance: string;
    confidence: number | null;
    verificationStatus: string;
    createdBy: string | null;
    createdAt: string;
    updatedAt: string;
  }>;
  meta: {
    as_of: string;
    source: string;
    stale: boolean;
    relationshipFilter?: string[];
    errors?: Partial<Record<"knowledge" | "documents" | "gaps" | "activity" | "edges", string>>;
  };
}

type NodeKind = "knowledge" | "document" | "gap";

/** Workstream A — relationship filter options for the typed-edge legend. */
const RELATIONSHIP_FILTERS = [
  "all",
  "DEPENDS_ON",
  "USES",
  "OWNED_BY",
  "CREATED_BY",
  "RELATED_TO",
  "SUPERSEDES",
  "CONFLICTS_WITH",
] as const;

interface GraphNode {
  id: string;
  kind: NodeKind;
  label: string;
  sublabel: string;
  raw: KnowledgeNode | DocumentNode | GapNode;
}

interface MemoryEdge {
  id: string;
  from: string;
  to: string;
  relation: "topic" | "keyword";
}

/** A durable, typed edge from `knowledge_edges` (Workstream A). */
interface TypedEdge {
  id: string;
  from: string;
  to: string;
  relationship: string;
  evidence: "verified" | "source-derived" | "keyword" | "inferred";
  provenance: string;
  confidence: number | null;
  verified: boolean;
  /** Orphan / dangling-reference flag (true when both endpoints are in-view). */
  valid: boolean;
}

const KIND_META: Record<
  NodeKind,
  {
    label: string;
    color: string;
    ring: string;
    tile: string;
    dot: string;
    activeBar: string;
    icon: typeof Brain;
  }
> = {
  knowledge: {
    label: "Confirmed knowledge",
    color: "text-emerald-700",
    ring: "border-emerald-500/40 bg-emerald-500/10",
    tile: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100",
    dot: "bg-emerald-500",
    activeBar: "from-emerald-500 to-teal-400",
    icon: Brain,
  },
  document: {
    label: "Knowledge docs",
    color: "text-sky-700",
    ring: "border-sky-500/40 bg-sky-500/10",
    tile: "bg-sky-50 text-sky-700 ring-1 ring-sky-100",
    dot: "bg-sky-500",
    activeBar: "from-sky-500 to-cyan-400",
    icon: FileText,
  },
  gap: {
    label: "Knowledge gaps",
    color: "text-amber-700",
    ring: "border-amber-500/40 bg-amber-500/10",
    tile: "bg-amber-50 text-amber-700 ring-1 ring-amber-100",
    dot: "bg-amber-500",
    activeBar: "from-amber-500 to-orange-400",
    icon: HelpCircle,
  },
};

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "what", "when", "where", "which", "how", "who",
  "does", "from", "this", "that", "have", "about", "into", "your", "are", "was",
  "were", "will", "can", "not", "but", "all", "any", "you", "our", "their",
  "its", "is", "of", "to", "in", "on", "at", "by", "or", "as", "an", "a", "do",
  "did", "there", "these", "those", "has", "had", "been", "be", "it", "if",
]);

function formatClock(iso: string) {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "—";
  }
}

function normalizeKey(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function tokenize(value: string): string[] {
  return normalizeKey(value)
    .split(/[^a-z0-9]+/i)
    .filter((t) => t.length >= 3 && !STOP_WORDS.has(t));
}

function nodeTopic(node: GraphNode): string {
  if (node.kind === "knowledge") return normalizeKey((node.raw as KnowledgeNode).topic);
  if (node.kind === "document") return normalizeKey((node.raw as DocumentNode).category);
  return "";
}

function nodeSearchText(node: GraphNode): string {
  if (node.kind === "knowledge") {
    const k = node.raw as KnowledgeNode;
    return `${k.topic} ${k.question_pattern} ${k.answer_text}`;
  }
  if (node.kind === "document") {
    const d = node.raw as DocumentNode;
    return `${d.title} ${d.category}`;
  }
  const g = node.raw as GapNode;
  return `${g.query} ${g.abstention_reason ?? ""}`;
}

/**
 * Derive edges from live fields:
 *   1. knowledge/document entries that share the same topic/category are linked
 *      in a star around the first entry (topic relation);
 *   2. gap queries link to up to three knowledge/document entries that share a
 *      meaningful keyword (keyword relation).
 */
function buildMemoryEdges(nodes: GraphNode[]): MemoryEdge[] {
  const edges: MemoryEdge[] = [];
  const seen = new Set<string>();

  const addEdge = (from: string, to: string, relation: MemoryEdge["relation"]) => {
    if (from === to) return;
    const [a, b] = from < to ? [from, to] : [to, from];
    const key = `${a}|${b}|${relation}`;
    if (seen.has(key)) return;
    seen.add(key);
    edges.push({ id: key, from: a, to: b, relation });
  };

  const groups = new Map<string, GraphNode[]>();
  for (const node of nodes) {
    if (node.kind === "gap") continue;
    const topic = nodeTopic(node);
    if (!topic) continue;
    const list = groups.get(topic);
    if (list) list.push(node);
    else groups.set(topic, [node]);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    for (let i = 1; i < group.length; i++) {
      addEdge(group[0].id, group[i].id, "topic");
    }
  }

  const anchors = nodes.filter((n) => n.kind !== "gap");
  for (const gap of nodes) {
    if (gap.kind !== "gap") continue;
    const gapTokens = new Set(tokenize(gap.label));
    if (gapTokens.size === 0) continue;
    const matches = anchors
      .filter((anchor) => {
        const tokens = new Set(tokenize(nodeSearchText(anchor)));
        for (const token of gapTokens) {
          if (tokens.has(token)) return true;
        }
        return false;
      })
      .slice(0, 3);
    for (const match of matches) addEdge(gap.id, match.id, "keyword");
  }

  return edges;
}

function useContainerWidth<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);
  const [width, setWidth] = useState(960);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const next = el.clientWidth;
      if (next > 0) setWidth(next);
    };
    update();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return [ref, width] as const;
}

function ConnectionMap({
  nodes,
  edges,
  typedEdges,
  orphanCount,
  danglingCount,
  selectedId,
  onSelect,
}: {
  nodes: GraphNode[];
  edges: MemoryEdge[];
  typedEdges?: TypedEdge[];
  orphanCount?: number;
  danglingCount?: number;
  selectedId: string | null;
  onSelect: (node: GraphNode) => void;
}) {
  const [containerRef, width] = useContainerWidth<HTMLDivElement>();
  const compact = width < 640;

  const visible = useMemo(() => {
    if (compact) return nodes.slice(0, 14);
    const byKind: Record<NodeKind, GraphNode[]> = {
      knowledge: [],
      document: [],
      gap: [],
    };
    for (const node of nodes) byKind[node.kind].push(node);
    return [
      ...byKind.knowledge.slice(0, 12),
      ...byKind.document.slice(0, 10),
      ...byKind.gap.slice(0, 10),
    ];
  }, [nodes, compact]);

  const visibleIds = useMemo(() => new Set(visible.map((n) => n.id)), [visible]);
  const visibleEdges = useMemo(
    () => edges.filter((e) => visibleIds.has(e.from) && visibleIds.has(e.to)),
    [edges, visibleIds],
  );

  const layout = useMemo(() => {
    const positions = new Map<string, { x: number; y: number; w: number }>();
    let height: number;

    if (compact) {
      const w = Math.min(Math.max(width - 24, 200), 320);
      const count = Math.max(visible.length, 1);
      height = Math.max(240, count * 62 + 28);
      visible.forEach((node, i) => {
        positions.set(node.id, {
          x: width / 2,
          y: 34 + i * 62,
          w,
        });
      });
    } else {
      const byKind: Record<NodeKind, GraphNode[]> = {
        knowledge: [],
        document: [],
        gap: [],
      };
      for (const node of visible) byKind[node.kind].push(node);
      const columns: Array<{ kind: NodeKind; x: number; list: GraphNode[] }> = [
        { kind: "knowledge", x: width * 0.16, list: byKind.knowledge },
        { kind: "document", x: width * 0.5, list: byKind.document },
        { kind: "gap", x: width * 0.84, list: byKind.gap },
      ];
      const maxCount = Math.max(1, ...columns.map((c) => c.list.length));
      height = Math.max(320, maxCount * 58 + 32);
      const w = Math.min(190, Math.max(130, width * 0.25));
      for (const column of columns) {
        const n = column.list.length;
        if (n === 0) continue;
        column.list.forEach((node, i) => {
          const y = n === 1 ? height / 2 : 30 + (i * (height - 60)) / (n - 1);
          positions.set(node.id, { x: column.x, y, w });
        });
      }
    }

    return { positions, height, nodeHeight: 44 };
  }, [visible, compact, width]);

  return (
    <div className="space-y-2">
      <div
        ref={containerRef}
        className="relative w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-50/60"
        style={{ height: layout.height }}
      >
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full"
          viewBox={`0 0 ${Math.max(width, 1)} ${layout.height}`}
          aria-hidden="true"
        >
          <defs>
            <marker
              id="memory-arrow-topic"
              markerWidth="6"
              markerHeight="6"
              refX="5"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L6,3 L0,6 z" fill="#94a3b8" />
            </marker>
            <marker
              id="memory-arrow-keyword"
              markerWidth="6"
              markerHeight="6"
              refX="5"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L6,3 L0,6 z" fill="#f59e0b" />
            </marker>
            <marker
              id="memory-arrow-verified"
              markerWidth="6"
              markerHeight="6"
              refX="5"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L6,3 L0,6 z" fill="#10b981" />
            </marker>
            <marker
              id="memory-arrow-inferred"
              markerWidth="6"
              markerHeight="6"
              refX="5"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L6,3 L0,6 z" fill="#94a3b8" />
            </marker>
          </defs>
          {visibleEdges.map((edge) => {
            const from = layout.positions.get(edge.from);
            const to = layout.positions.get(edge.to);
            if (!from || !to) return null;
            const midX = (from.x + to.x) / 2;
            const midY = (from.y + to.y) / 2;
            const d = compact
              ? `M ${from.x} ${from.y + 22} C ${from.x} ${midY}, ${to.x} ${midY}, ${to.x} ${to.y - 22}`
              : `M ${from.x} ${from.y} C ${midX} ${from.y}, ${midX} ${to.y}, ${to.x} ${to.y}`;
            const isTopic = edge.relation === "topic";
            return (
              <path
                key={edge.id}
                d={d}
                fill="none"
                stroke={isTopic ? "#94a3b8" : "#f59e0b"}
                strokeWidth={isTopic ? 1.4 : 1.6}
                strokeDasharray={isTopic ? undefined : "4 4"}
                strokeOpacity={0.55}
                markerEnd={
                  isTopic
                    ? "url(#memory-arrow-topic)"
                    : "url(#memory-arrow-keyword)"
                }
              />
            );
          })}
          {/* Workstream A — durable typed relationships. Verified / source-derived
              edges are solid green; keyword / inferred are dashed grey so an
              inference is never visually mistaken for a fact. */}
          {typedEdges?.map((edge) => {
            const from = layout.positions.get(edge.from);
            const to = layout.positions.get(edge.to);
            if (!from || !to) return null;
            const midX = (from.x + to.x) / 2;
            const midY = (from.y + to.y) / 2;
            const d = compact
              ? `M ${from.x} ${from.y + 22} C ${from.x} ${midY}, ${to.x} ${midY}, ${to.x} ${to.y - 22}`
              : `M ${from.x} ${from.y} C ${midX} ${from.y}, ${midX} ${to.y}, ${to.x} ${to.y}`;
            const verified = edge.verified;
            return (
              <path
                key={`t-${edge.id}`}
                d={d}
                fill="none"
                stroke={verified ? "#10b981" : "#94a3b8"}
                strokeWidth={verified ? 2 : 1.2}
                strokeDasharray={verified ? undefined : "5 4"}
                strokeOpacity={verified ? 0.85 : 0.5}
                markerEnd={verified ? "url(#memory-arrow-verified)" : "url(#memory-arrow-inferred)"}
                data-relationship={edge.relationship}
              />
            );
          })}
        </svg>

        {visible.map((node) => {
          const pos = layout.positions.get(node.id);
          if (!pos) return null;
          const meta = KIND_META[node.kind];
          const Icon = meta.icon;
          const isSelected = selectedId === node.id;
          return (
            <button
              key={node.id}
              type="button"
              onClick={() => onSelect(node)}
              title={node.label}
              className={`absolute flex items-center gap-1.5 rounded-xl border bg-white px-2 py-1.5 text-left transition-all ${
                isSelected
                  ? "z-10 border-slate-900 shadow-[0_10px_24px_-16px_rgba(15,23,42,0.6)] ring-2 ring-slate-900/10"
                  : "border-slate-200 hover:z-10 hover:border-slate-300 hover:shadow-sm"
              }`}
              style={{
                left: pos.x - pos.w / 2,
                top: pos.y - layout.nodeHeight / 2,
                width: pos.w,
                height: layout.nodeHeight,
              }}
            >
              <span
                className={`grid size-6 shrink-0 place-items-center rounded-md ${meta.tile}`}
              >
                <Icon className="size-3" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[10px] font-semibold leading-tight text-slate-800">
                  {node.label || "(untitled)"}
                </span>
                <span className="block truncate text-[9px] uppercase tracking-wider text-slate-400">
                  {node.sublabel || meta.label}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-500">
        <span className="inline-flex items-center gap-1">
          <span className="h-px w-4 bg-slate-400" /> shared topic / category
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-px w-4 border-t border-dashed border-amber-500" />
          gap keyword match
        </span>
        {typedEdges && typedEdges.length > 0 && (
          <>
            <span className="inline-flex items-center gap-1">
              <span className="h-0.5 w-4 bg-emerald-500" /> verified / source-derived
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-px w-4 border-t border-dashed border-slate-400" />
              inferred / keyword
            </span>
          </>
        )}
        <span className="ml-auto font-mono">
          {visibleEdges.length} connection{visibleEdges.length === 1 ? "" : "s"}
          {typedEdges && typedEdges.length > 0 ? ` · ${typedEdges.length} typed` : ""}
        </span>
        {typeof orphanCount === "number" && orphanCount > 0 && (
          <span className="w-full text-slate-400">
            {orphanCount} node{orphanCount === 1 ? "" : "s"} have no connections
            (orphans).
          </span>
        )}
        {typeof danglingCount === "number" && danglingCount > 0 && (
          <span className="w-full text-rose-500">
            {danglingCount} typed relationship{danglingCount === 1 ? " has" : "s have"} a
            reference to an entry not in this view (dangling) — shown hidden, not
            fabricated.
          </span>
        )}
        {visible.length < nodes.length && (
          <span className="w-full text-slate-400">
            Showing the first {visible.length} of {nodes.length} matching nodes — use
            search or filters to focus the map.
          </span>
        )}
        {visible.length > 1 && visibleEdges.length === 0 && (
          <span className="w-full text-slate-400">
            No shared-topic or keyword links among these entries yet.
          </span>
        )}
      </div>
    </div>
  );
}

export function MemoryGraph() {
  const [data, setData] = useState<MemoryGraphPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<NodeKind | "all">("all");
  const [relFilter, setRelFilter] = useState<string>("all");
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [lastLoadedAt, setLastLoadedAt] = useState<string | null>(null);
  const inflight = useRef(false);

  const load = useCallback(async () => {
    if (inflight.current) return;
    inflight.current = true;
    setLoading(true);
    try {
      // studioClient is the single envelope-unwrap implementation; the
      // memory-graph route wraps its payload in `{ success, data }`.
      const payload = await studioGet<MemoryGraphPayload>("/api/sysadmin/memory-graph");
      if (!payload) throw new Error("empty payload");
      setData(payload);
      setError(null);
      setLastLoadedAt(new Date().toISOString());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load memory graph");
    } finally {
      inflight.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Defer so setState calls happen outside the synchronous effect body.
    const handle = window.setTimeout(() => void load(), 0);
    return () => window.clearTimeout(handle);
  }, [load]);

  const allNodes = useMemo<GraphNode[]>(() => {
    if (!data) return [];
    return [
      ...data.knowledge.map((k) => ({
        id: `k-${k.id}`,
        kind: "knowledge" as const,
        label: k.question_pattern,
        sublabel: k.topic,
        raw: k,
      })),
      ...data.documents.map((d) => ({
        id: `d-${d.id}`,
        kind: "document" as const,
        label: d.title,
        sublabel: d.category,
        raw: d,
      })),
      ...data.gaps.map((g) => ({
        id: `g-${g.id}`,
        kind: "gap" as const,
        label: g.query,
        sublabel: g.status,
        raw: g,
      })),
    ];
  }, [data]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allNodes.filter((n) => {
      if (kindFilter !== "all" && n.kind !== kindFilter) return false;
      if (q && !n.label.toLowerCase().includes(q) && !n.sublabel.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [allNodes, query, kindFilter]);

  const edges = useMemo(() => buildMemoryEdges(filtered), [filtered]);

  // ── Workstream A: durable typed relationships + orphan/invalid detection ──
  const typedEdges = useMemo<TypedEdge[]>(() => {
    if (!data?.edges || data.edges.length === 0) return [];
    const nodeIds = new Set(filtered.map((n) => n.id));
    // Map an edge's (kind, id) to the local node id prefix used by allNodes.
    const toNodeId = (kind: string, id: string) => {
      const prefix = kind === "knowledge" ? "k-" : kind === "document" ? "d-" : kind === "gap" ? "g-" : "a-";
      return `${prefix}${id}`;
    };
    return data.edges.map((e) => {
      const from = toNodeId(e.source.kind, e.source.id);
      const to = toNodeId(e.target.kind, e.target.id);
      const verified = e.evidence === "verified" || e.evidence === "source-derived";
      return {
        id: e.id,
        from,
        to,
        relationship: e.relationship,
        evidence: e.evidence,
        provenance: e.provenance,
        // Confidence only when a real scorer produced it; keyword/inferred → null.
        confidence: e.evidence === "keyword" || e.evidence === "inferred" ? null : e.confidence,
        verified,
        // Orphan / dangling reference: the endpoint is not in the visible node set.
        valid: nodeIds.has(from) && nodeIds.has(to),
      };
    });
  }, [data, filtered]);

  // Apply the relationship filter (Workstream A requirement 8).
  const visibleTypedEdges = useMemo(
    () =>
      typedEdges.filter(
        (e) =>
          e.valid &&
          (relFilter === "all" || e.relationship === relFilter) &&
          (verifiedOnly ? e.verified : true)
      ),
    [typedEdges, relFilter, verifiedOnly]
  );

  // Orphan + invalid-reference detection (Workstream A requirement 9).
  const orphanReport = useMemo(() => {
    const validTyped = typedEdges.filter((e) => e.valid);
    const incident = new Set<string>();
    for (const e of [...edges, ...validTyped]) {
      incident.add(e.from);
      incident.add(e.to);
    }
    const orphanNodes = filtered.filter((n) => !incident.has(n.id)).map((n) => n.id);
    const dangling = typedEdges.filter((e) => !e.valid);
    return {
      orphanCount: orphanNodes.length,
      danglingCount: dangling.length,
    };
  }, [typedEdges, edges, filtered]);

  const counts = useMemo(
    () => ({
      knowledge: data?.knowledge.length ?? 0,
      document: data?.documents.length ?? 0,
      gap: data?.gaps.length ?? 0,
    }),
    [data],
  );

  const sectionError = (section: "knowledge" | "documents" | "gaps" | "activity") =>
    data?.meta?.errors?.[section] ?? null;

  const totalNodes = allNodes.length;
  const isEmpty = !loading && !error && totalNodes === 0;

  const summary = [
    {
      kind: "knowledge" as const,
      label: "Confirmed knowledge",
      value: counts.knowledge,
      icon: Brain,
      tile: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100",
      bar: "from-emerald-500 to-teal-400",
    },
    {
      kind: "document" as const,
      label: "Knowledge docs",
      value: counts.document,
      icon: FileText,
      tile: "bg-sky-50 text-sky-700 ring-1 ring-sky-100",
      bar: "from-sky-500 to-cyan-400",
    },
    {
      kind: "gap" as const,
      label: "Open knowledge gaps",
      value: counts.gap,
      icon: HelpCircle,
      tile: "bg-amber-50 text-amber-700 ring-1 ring-amber-100",
      bar: "from-amber-500 to-orange-400",
    },
    {
      kind: null,
      label: "Agent activity · 7d",
      value: data?.activity.length ?? 0,
      icon: Activity,
      tile: "bg-violet-50 text-violet-700 ring-1 ring-violet-100",
      bar: "from-violet-500 to-fuchsia-400",
    },
  ];

  const activityFeed = (compact: boolean) => (
    <div className="space-y-0.5">
      {data!.activity.slice(0, compact ? 20 : 30).map((a, i) => (
        <div
          key={i}
          className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] text-slate-500 transition-colors hover:bg-slate-50"
        >
          <span
            className={`size-1.5 shrink-0 rounded-full ${
              a.tool_status === "ok"
                ? "bg-emerald-500"
                : a.tool_status === "error"
                  ? "bg-rose-500"
                  : "bg-amber-500"
            }`}
          />
          <span className="truncate font-mono text-slate-700">
            {a.tool_name ?? a.lane}
          </span>
          <span className="ml-auto shrink-0 tabular-nums text-slate-400">
            {formatClock(a.created_at)}
          </span>
        </div>
      ))}
    </div>
  );

  return (
    <div className="studio-scroll h-full overflow-y-auto">
      <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 p-4 sm:p-6">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid size-11 place-items-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-400 text-white shadow-[0_10px_24px_-12px_rgba(5,150,105,0.75)]">
              <BrainCircuit className="size-5" />
            </span>
            <div>
              <p className="studio-eyebrow">Institutional memory</p>
              <h1 className="mt-0.5 text-xl font-semibold tracking-tight text-slate-900">
                Memory Graph
              </h1>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                Confirmed knowledge, published docs and open gaps from live queries.
                {lastLoadedAt && (
                  <span className="inline-flex items-center gap-1 font-mono text-[10px] text-slate-400">
                    <Clock className="size-3" />
                    {new Date(lastLoadedAt).toLocaleTimeString()}
                  </span>
                )}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="studio-surface inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>

        {/* Error banner */}
        {error && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertTriangle className="size-4 shrink-0" />
            <span className="flex-1">Memory graph unavailable: {error}.</span>
            <button
              type="button"
              onClick={() => void load()}
              className="rounded-lg border border-rose-200 bg-white px-2.5 py-1 text-xs font-medium text-rose-700 hover:bg-rose-50"
            >
              Retry
            </button>
          </div>
        )}

        {/* Section-level errors (partial degradation) */}
        {data?.meta?.errors && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
            <AlertTriangle className="size-3.5 shrink-0" />
            Some sections could not be loaded and show as unavailable:{" "}
            <span className="font-mono">{Object.keys(data.meta.errors).join(", ")}</span>
          </div>
        )}

        {/* Summary tiles — click to filter */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {summary.map((s) => {
            const Icon = s.icon;
            const active = s.kind !== null && kindFilter === s.kind;
            return (
              <button
                key={s.label}
                type="button"
                onClick={() => s.kind && setKindFilter(active ? "all" : s.kind)}
                disabled={s.kind === null}
                className={`studio-surface studio-lift relative overflow-hidden p-4 text-left ${
                  active ? "border-slate-900/20 ring-2 ring-slate-900/10" : ""
                } ${s.kind ? "" : "cursor-default"}`}
              >
                <span
                  aria-hidden
                  className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${s.bar}`}
                />
                <div className="flex items-center justify-between">
                  <span className={`grid size-8 place-items-center rounded-lg ${s.tile}`}>
                    <Icon className="size-3.5" />
                  </span>
                  {loading && !data && <span className="studio-skeleton h-2 w-8" />}
                </div>
                <p className="mt-3 font-mono text-2xl font-semibold tabular-nums tracking-tight text-slate-900">
                  {loading && !data ? "…" : s.value}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-slate-500">{s.label}</p>
              </button>
            );
          })}
        </div>

        {loading && !data && (
          <div className="studio-surface space-y-3 p-5">
            <div className="studio-skeleton h-3 w-40" />
            <div className="studio-skeleton h-56 w-full rounded-xl" />
          </div>
        )}

        {isEmpty && (
          <div className="flex h-72 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 text-center">
            <span className="grid size-14 place-items-center rounded-2xl bg-slate-100 text-slate-400">
              <Brain className="size-7" />
            </span>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                No memory recorded yet
              </p>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                Nothing has been confirmed into the knowledge base, no documents
                published, and no agent abstentions recorded. Nodes and their links
                appear here as the system actually learns — this graph never shows
                sample data.
              </p>
            </div>
          </div>
        )}

        {data && !isEmpty && (
          <div className="grid gap-4 lg:grid-cols-[16rem_minmax(0,1fr)]">
            {/* Left rail: filters + activity */}
            <aside className="flex flex-col gap-3 lg:sticky lg:top-4 lg:self-start">
              <div className="studio-surface space-y-3 p-3">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search memory…"
                    aria-label="Search memory"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-8 text-xs text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-teal-400 focus:bg-white focus:ring-2 focus:ring-teal-100"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      aria-label="Clear search"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>

                <div>
                  <p className="mb-1.5 font-mono text-[9px] font-medium uppercase tracking-[0.14em] text-slate-400">
                    Relationship
                  </p>
                  <div className="flex flex-wrap gap-1">
                    {RELATIONSHIP_FILTERS.map((r) => {
                      const active = relFilter === r;
                      return (
                        <button
                          key={r}
                          type="button"
                          onClick={() => setRelFilter(r)}
                          className={`rounded-full px-2 py-1 text-[10px] font-medium transition-colors ${
                            active
                              ? "bg-slate-900 text-white"
                              : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                          }`}
                        >
                          {r}
                        </button>
                      );
                    })}
                  </div>
                  <label className="mt-2 flex items-center gap-1.5 text-[10px] text-slate-500">
                    <input
                      type="checkbox"
                      checked={verifiedOnly}
                      onChange={(e) => setVerifiedOnly(e.target.checked)}
                      className="accent-slate-900"
                    />
                    Verified / source-derived only
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-1">
                  {(["all", "knowledge", "document", "gap"] as const).map((k) => {
                    const active = kindFilter === k;
                    const count = k === "all" ? totalNodes : counts[k];
                    const meta = k === "all" ? null : KIND_META[k];
                    const Icon = meta?.icon;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setKindFilter(k)}
                        className={`flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                          active
                            ? "bg-slate-900 text-white"
                            : "text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        {Icon ? (
                          <Icon
                            className={`size-3.5 ${active ? "text-teal-300" : meta!.color}`}
                          />
                        ) : (
                          <BrainCircuit
                            className={`size-3.5 ${active ? "text-teal-300" : "text-slate-400"}`}
                          />
                        )}
                        <span className="flex-1 text-left">
                          {k === "all" ? "All memory" : meta!.label}
                        </span>
                        <span
                          className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                            active ? "bg-white/15 text-white" : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Activity feed (desktop) */}
              {data.activity.length > 0 && (
                <div className="studio-surface hidden flex-col p-3 lg:flex">
                  <div className="mb-2 flex items-center gap-1.5 px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                    <Activity className="size-3.5 text-violet-600" />
                    Agent activity · 7d
                  </div>
                  <div className="studio-scroll max-h-72 overflow-y-auto">
                    {activityFeed(false)}
                  </div>
                </div>
              )}
              {sectionError("activity") && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                  Activity feed unavailable
                </div>
              )}
            </aside>

            {/* Main: connected graph + node cards */}
            <main className="relative min-w-0 space-y-4">
              {/* Studio-wide read-only, evidence-grounded assistant (Workstream B). */}
              <StudioAssistant workspace="knowledge-graph" selectedEntity={selected?.id ?? null} />
              <section className="studio-surface space-y-3 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="grid size-8 place-items-center rounded-lg bg-slate-100 text-slate-600">
                      <Network className="size-4" />
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold tracking-tight text-slate-900">
                        Connected memory map
                      </h2>
                      <p className="text-[11px] text-slate-500">
                        Live links between confirmed knowledge, docs and open gaps.
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[10px] text-slate-500">
                    {filtered.length} shown · {edges.length} links
                  </span>
                </div>

                {filtered.length === 0 ? (
                  <div className="flex h-48 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 text-center">
                    <Search className="size-5 text-slate-400" />
                    <p className="text-xs font-medium text-slate-600">
                      No memory matches your filter.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setQuery("");
                        setKindFilter("all");
                      }}
                      className="text-[11px] font-medium text-teal-700 underline-offset-2 hover:underline"
                    >
                      Clear search and filters
                    </button>
                  </div>
                ) : (
                  <ConnectionMap
                    nodes={filtered}
                    edges={edges}
                    typedEdges={visibleTypedEdges}
                    orphanCount={orphanReport.orphanCount}
                    danglingCount={orphanReport.danglingCount}
                    selectedId={selected?.id ?? null}
                    onSelect={(node) =>
                      setSelected((prev) => (prev?.id === node.id ? null : node))
                    }
                  />
                )}
              </section>

              {selected && (
                <section className="studio-surface p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                        Selected node
                      </p>
                      <h3 className="mt-0.5 break-words text-sm font-semibold text-slate-900">
                        {selected.label || "(untitled)"}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelected(null)}
                      aria-label="Close node detail"
                      className="text-slate-400 hover:text-slate-700"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                  <NodeDetail node={selected} />
                </section>
              )}

              <div className="flex items-center justify-between px-0.5 text-[11px] text-slate-500">
                <span>
                  Showing <span className="font-semibold text-slate-700">{filtered.length}</span>{" "}
                  of {totalNodes} memory nodes
                </span>
                {data.meta.stale && (
                  <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700">
                    Stale data
                  </span>
                )}
              </div>

              {filtered.length > 0 && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {filtered.map((node) => {
                    const meta = KIND_META[node.kind];
                    const Icon = meta.icon;
                    const isSelected = selected?.id === node.id;
                    return (
                      <button
                        key={node.id}
                        type="button"
                        onClick={() =>
                          setSelected(isSelected ? null : node)
                        }
                        className={`group relative overflow-hidden rounded-2xl border bg-white p-4 text-left transition-all duration-200 ${
                          isSelected
                            ? "border-slate-300 shadow-[0_18px_40px_-24px_rgba(15,23,42,0.35)] ring-2 ring-slate-900/5"
                            : "border-slate-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_18px_40px_-26px_rgba(15,23,42,0.3)]"
                        }`}
                      >
                        <span
                          aria-hidden
                          className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${meta.activeBar} ${
                            isSelected
                              ? "opacity-100"
                              : "opacity-0 transition-opacity group-hover:opacity-70"
                          }`}
                        />
                        <div className="flex items-start gap-3">
                          <span
                            className={`mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg ${meta.tile}`}
                          >
                            <Icon className="size-3.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p
                              className="line-clamp-2 text-xs font-semibold leading-snug text-slate-900"
                              title={node.label}
                            >
                              {node.label || "(untitled)"}
                            </p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-medium ${
                                  node.kind === "knowledge"
                                    ? "bg-emerald-50 text-emerald-700"
                                    : node.kind === "document"
                                      ? "bg-sky-50 text-sky-700"
                                      : "bg-amber-50 text-amber-700"
                                }`}
                              >
                                <span className={`size-1 rounded-full ${meta.dot}`} />
                                {meta.label}
                              </span>
                              <span className="truncate text-[10px] uppercase tracking-wider text-slate-400">
                                {node.sublabel}
                              </span>
                            </div>
                          </div>
                          <ChevronDown
                            className={`size-3.5 shrink-0 text-slate-300 transition-transform ${
                              isSelected ? "rotate-180 text-slate-500" : ""
                            }`}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Mobile activity feed (below the grid) */}
              {data.activity.length > 0 && (
                <div className="studio-surface p-3 lg:hidden">
                  <div className="mb-2 flex items-center gap-1.5 px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                    <Activity className="size-3.5 text-violet-600" />
                    Agent activity · 7d
                  </div>
                  <div className="studio-scroll max-h-48 overflow-y-auto">
                    {activityFeed(true)}
                  </div>
                </div>
              )}
            </main>
          </div>
        )}
      </div>
    </div>
  );
}

function NodeDetail({ node }: { node: GraphNode }) {
  if (node.kind === "knowledge") {
    const k = node.raw as KnowledgeNode;
    return (
      <div className="mt-3 space-y-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
        <p className="line-clamp-4 leading-relaxed text-slate-700">{k.answer_text}</p>
        <p>
          persona: <span className="font-mono text-slate-700">{k.persona}</span> · source:{" "}
          <span className="font-mono text-slate-700">{k.source_kind}</span>
        </p>
        <p>confirmed {new Date(k.created_at).toLocaleDateString()}</p>
      </div>
    );
  }
  if (node.kind === "document") {
    const d = node.raw as DocumentNode;
    return (
      <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
        <p>
          owner: <span className="font-mono text-slate-700">{d.owner_role}</span> · v{d.version}
        </p>
        <p>updated {new Date(d.updated_at).toLocaleDateString()}</p>
      </div>
    );
  }
  const g = node.raw as GapNode;
  return (
    <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
      <p className="rounded-lg border border-amber-100 bg-amber-50 px-2.5 py-1.5 text-amber-800">
        {g.abstention_reason ?? "Agent abstained — no confirmed answer exists."}
      </p>
      <p>
        status: <span className="font-mono text-slate-700">{g.status}</span> · recorded{" "}
        {new Date(g.created_at).toLocaleDateString()}
      </p>
    </div>
  );
}
