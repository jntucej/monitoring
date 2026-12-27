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
 *   - no localStorage, no fabricated nodes, no demo mode.
 *
 * Layout: responsive — sidebar filters + graph canvas on desktop, stacked
 * cards on mobile (the graph canvas is a progressive enhancement, not the
 * only way to read the memory).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Brain,
  BookOpen,
  AlertTriangle,
  Activity,
  RefreshCw,
  Search,
  X,
  CircleDot,
  FileText,
  HelpCircle,
} from "lucide-react";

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
  meta: {
    as_of: string;
    source: string;
    stale: boolean;
    errors?: Partial<Record<"knowledge" | "documents" | "gaps" | "activity", string>>;
  };
}

type NodeKind = "knowledge" | "document" | "gap";

interface GraphNode {
  id: string;
  kind: NodeKind;
  label: string;
  sublabel: string;
  raw: KnowledgeNode | DocumentNode | GapNode;
}

const KIND_META: Record<NodeKind, { label: string; color: string; ring: string; icon: typeof Brain }> = {
  knowledge: { label: "Confirmed knowledge", color: "text-emerald-600", ring: "border-emerald-500/40 bg-emerald-500/10", icon: Brain },
  document: { label: "Knowledge docs", color: "text-sky-600", ring: "border-sky-500/40 bg-sky-500/10", icon: FileText },
  gap: { label: "Knowledge gaps", color: "text-amber-600", ring: "border-amber-500/40 bg-amber-500/10", icon: HelpCircle },
};

export function MemoryGraph() {
  const [data, setData] = useState<MemoryGraphPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<NodeKind | "all">("all");
  const [selected, setSelected] = useState<GraphNode | null>(null);
  const [lastLoadedAt, setLastLoadedAt] = useState<string | null>(null);
  const inflight = useRef(false);

  const load = useCallback(async () => {
    if (inflight.current) return;
    inflight.current = true;
    setLoading(true);
    try {
      const res = await fetch("/api/sysadmin/memory-graph", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = (await res.json()) as { data?: MemoryGraphPayload };
      const payload = body.data;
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
    void load();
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
      if (q && !n.label.toLowerCase().includes(q) && !n.sublabel.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allNodes, query, kindFilter]);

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

  return (
    <div className="flex h-full flex-col gap-4 overflow-hidden">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-lg font-semibold text-text-primary">
            <Brain className="h-5 w-5 text-emerald-600" />
            Institutional Memory Graph
          </h1>
          <p className="text-xs text-text-tertiary">
            Real memory: confirmed knowledge, published docs, and open gaps from live queries
            {lastLoadedAt && (
              <span className="ml-2 text-text-tertiary">
                · as of {new Date(lastLoadedAt).toLocaleTimeString()}
              </span>
            )}
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={loading}
          className="flex items-center gap-1.5 rounded-lg border border-border bg-bg-surface px-3 py-1.5 text-xs font-medium text-text-primary hover:bg-bg-elevated disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Error banner */}
      {error && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-600">
          Memory graph unavailable: {error}.{" "}
          <button type="button" onClick={() => void load()} className="underline">
            Retry
          </button>
        </div>
      )}

      {/* Section-level errors (partial degradation) */}
      {data?.meta?.errors && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-xs text-amber-700">
          Some sections could not be loaded and show as unavailable:{" "}
          {Object.keys(data.meta.errors).join(", ")}
        </div>
      )}

      <div className="flex min-h-0 flex-1 flex-col gap-4 lg:flex-row">
        {/* Left rail: filters + counts */}
        <aside className="flex shrink-0 flex-col gap-3 lg:w-64">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-text-tertiary" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search memory…"
              className="w-full rounded-lg border border-border bg-bg-surface py-2 pl-9 pr-8 text-xs text-text-primary placeholder:text-text-tertiary focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-text-primary"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5 lg:flex-col">
            {(["all", "knowledge", "document", "gap"] as const).map((k) => {
              const active = kindFilter === k;
              const count = k === "all" ? totalNodes : counts[k];
              const meta = k === "all" ? null : KIND_META[k];
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => setKindFilter(k)}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                    active
                      ? "border-emerald-500/50 bg-emerald-500/10 text-text-primary"
                      : "border-border bg-bg-surface text-text-tertiary hover:bg-bg-elevated"
                  }`}
                >
                  {meta ? <meta.icon className={`h-3.5 w-3.5 ${meta.color}`} /> : <CircleDot className="h-3.5 w-3.5" />}
                  <span className="flex-1 text-left">
                    {k === "all" ? "All memory" : meta!.label}
                  </span>
                  <span className="tabular-nums">{count}</span>
                </button>
              );
            })}
          </div>

          {/* Activity feed (desktop) */}
          {data && data.activity.length > 0 && (
            <div className="hidden min-h-0 flex-1 flex-col rounded-lg border border-border bg-bg-surface lg:flex">
              <div className="flex items-center gap-1.5 border-b border-border px-3 py-2 text-xs font-medium text-text-primary">
                <Activity className="h-3.5 w-3.5 text-sky-600" />
                Agent activity (7d)
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-2">
                {data.activity.slice(0, 30).map((a, i) => (
                  <div key={i} className="flex items-center gap-2 rounded px-2 py-1 text-[11px] text-text-tertiary hover:bg-bg-elevated">
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        a.tool_status === "ok" ? "bg-emerald-500" : a.tool_status === "error" ? "bg-red-500" : "bg-amber-500"
                      }`}
                    />
                    <span className="truncate font-mono">{a.tool_name ?? a.lane}</span>
                    <span className="ml-auto shrink-0 tabular-nums">
                      {new Date(a.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
          {sectionError("activity") && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700">
              Activity feed unavailable
            </div>
          )}
        </aside>

        {/* Main: node grid (responsive cards — works at every width) */}
        <main className="min-h-0 flex-1 overflow-y-auto">
          {loading && !data && (
            <div className="flex h-40 items-center justify-center text-sm text-text-tertiary">
              Loading institutional memory…
            </div>
          )}

          {isEmpty && (
            <div className="flex h-64 flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border text-center">
              <Brain className="h-8 w-8 text-text-tertiary" />
              <div>
                <p className="text-sm font-medium text-text-primary">No memory recorded yet</p>
                <p className="mt-1 max-w-sm text-xs text-text-tertiary">
                  Nothing has been confirmed into the knowledge base, no documents published, and no
                  agent abstentions recorded. Nodes appear here as the system actually learns — this
                  graph never shows sample data.
                </p>
              </div>
            </div>
          )}

          {!isEmpty && filtered.length === 0 && (
            <div className="flex h-40 items-center justify-center text-sm text-text-tertiary">
              No memory matches your filter.
            </div>
          )}

          {filtered.length > 0 && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((node) => {
                const meta = KIND_META[node.kind];
                const Icon = meta.icon;
                const isSelected = selected?.id === node.id;
                return (
                  <button
                    key={node.id}
                    type="button"
                    onClick={() => setSelected(isSelected ? null : node)}
                    className={`rounded-lg border p-3 text-left transition-colors ${
                      isSelected ? meta.ring : "border-border bg-bg-surface hover:bg-bg-elevated"
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${meta.color}`} />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-text-primary" title={node.label}>
                          {node.label || "(untitled)"}
                        </p>
                        <p className="mt-0.5 text-[10px] uppercase tracking-wider text-text-tertiary">
                          {node.sublabel}
                        </p>
                      </div>
                    </div>
                    {isSelected && <NodeDetail node={node} />}
                  </button>
                );
              })}
            </div>
          )}

          {/* Mobile activity feed (below the grid) */}
          {data && data.activity.length > 0 && (
            <div className="mt-4 rounded-lg border border-border bg-bg-surface lg:hidden">
              <div className="flex items-center gap-1.5 border-b border-border px-3 py-2 text-xs font-medium text-text-primary">
                <Activity className="h-3.5 w-3.5 text-sky-600" />
                Agent activity (7d)
              </div>
              <div className="max-h-48 overflow-y-auto p-2">
                {data.activity.slice(0, 20).map((a, i) => (
                  <div key={i} className="flex items-center gap-2 rounded px-2 py-1 text-[11px] text-text-tertiary">
                    <span
                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                        a.tool_status === "ok" ? "bg-emerald-500" : a.tool_status === "error" ? "bg-red-500" : "bg-amber-500"
                      }`}
                    />
                    <span className="truncate font-mono">{a.tool_name ?? a.lane}</span>
                    <span className="ml-auto shrink-0 tabular-nums">
                      {new Date(a.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function NodeDetail({ node }: { node: GraphNode }) {
  if (node.kind === "knowledge") {
    const k = node.raw as KnowledgeNode;
    return (
      <div className="mt-2 space-y-1.5 border-t border-border/60 pt-2 text-[11px] text-text-tertiary">
        <p className="line-clamp-3 text-text-primary">{k.answer_text}</p>
        <p>
          persona: <span className="font-mono">{k.persona}</span> · source:{" "}
          <span className="font-mono">{k.source_kind}</span>
        </p>
        <p>confirmed {new Date(k.created_at).toLocaleDateString()}</p>
      </div>
    );
  }
  if (node.kind === "document") {
    const d = node.raw as DocumentNode;
    return (
      <div className="mt-2 space-y-1 border-t border-border/60 pt-2 text-[11px] text-text-tertiary">
        <p>
          owner: <span className="font-mono">{d.owner_role}</span> · v{d.version}
        </p>
        <p>updated {new Date(d.updated_at).toLocaleDateString()}</p>
      </div>
    );
  }
  const g = node.raw as GapNode;
  return (
    <div className="mt-2 space-y-1 border-t border-border/60 pt-2 text-[11px] text-text-tertiary">
      <p className="text-amber-700">
        {g.abstention_reason ?? "Agent abstained — no confirmed answer exists."}
      </p>
      <p>
        status: <span className="font-mono">{g.status}</span> · recorded{" "}
        {new Date(g.created_at).toLocaleDateString()}
      </p>
    </div>
  );
}

export default MemoryGraph;