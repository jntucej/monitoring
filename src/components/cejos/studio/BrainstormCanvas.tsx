"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ReactFlow,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlowProvider,
  useNodesState,
  useEdgesState,
  addEdge,
  useReactFlow,
  Handle,
  Position,
  ConnectionMode,
  type Node,
  type Edge,
  type Connection,
  type NodeTypes,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  File,
  Plus,
  Link as LinkIcon,
  ZoomIn,
  Tag,
  Activity,
  Sparkles,
  Search,
  MessageSquare,
  Send,
  X,
  Cpu,
  Shield,
  Users,
  Box,
  Layers,
  Trash,
  Download,
  Upload,
  Clock,
  StickyNote,
  Loader2,
  AlertTriangle,
  Check,
  RefreshCw,
  Save,
} from "lucide-react";

// ── Node data types ─────────────────────────────────────────────
interface ArchNodeData {
  label: string;
  type: string;
  layer: string;
  tech?: string;
  description?: string;
  constraints?: string;
  shape: "cylinder" | "cube" | "sphere" | "hex" | "note";
  color: string;
  [key: string]: unknown;
}

const NODE_COLORS = [
  "#0d9488",
  "#2563eb",
  "#7c3aed",
  "#d97706",
  "#dc2626",
  "#059669",
  "#64748b",
];

const LAYER_COLORS: Record<string, string> = {
  cloud: "#8b5cf6",
  edge: "#14b8a6",
  data: "#ef4444",
  intelligence: "#10b981",
  governance: "#f59e0b",
  user: "#3b82f6",
  notes: "#d97706",
};

const LAYER_ORDER = [
  "cloud",
  "edge",
  "data",
  "intelligence",
  "governance",
  "user",
  "notes",
];

/** Four-sided handles so components and notes can be linked in any direction. */
function NodeHandles({ color }: { color: string }) {
  const base = "!size-2.5 !border-2 !border-white";
  const style = { background: color };
  return (
    <>
      <Handle type="target" position={Position.Top} className={base} style={style} />
      <Handle type="source" position={Position.Bottom} className={base} style={style} />
      <Handle type="target" position={Position.Left} className={base} style={style} />
      <Handle type="source" position={Position.Right} className={base} style={style} />
    </>
  );
}

// ── Custom 3D-style nodes ───────────────────────────────────────
function NodeLabel({ data }: { data: ArchNodeData }) {
  return (
    <>
      <div className="node-label mb-1 max-w-[132px] text-center text-[10px] font-semibold leading-tight text-slate-800">
        {data.label}
      </div>
      <div className="node-type mt-1 text-[8px] font-medium uppercase tracking-wider text-slate-400">
        {data.type}
      </div>
    </>
  );
}

function CylinderNode({ data }: { data: ArchNodeData }) {
  return (
    <div className="relative flex flex-col items-center">
      <NodeHandles color={data.color} />
      <div className="node-label mb-1 max-w-[132px] text-center text-[10px] font-semibold leading-tight text-slate-800">
        {data.label}
      </div>
      <div className="node-shell relative h-20 w-16" style={{ perspective: "200px" }}>
        {/* Top ellipse */}
        <div
          className="absolute left-0 top-0 h-6 w-full rounded-[50%]"
          style={{ background: data.color, filter: "brightness(1.2)" }}
        />
        {/* Body */}
        <div
          className="absolute left-0 top-3 h-14 w-full rounded-lg"
          style={{
            background: `linear-gradient(90deg, ${data.color}cc, ${data.color}88, ${data.color}cc)`,
            borderTop: "3px solid transparent",
            borderBottom: "3px solid transparent",
          }}
        />
        {/* Bottom ellipse */}
        <div
          className="absolute bottom-0 left-0 h-6 w-full rounded-[50%]"
          style={{ background: data.color, filter: "brightness(0.8)" }}
        />
      </div>
      <div className="node-type mt-1 text-[8px] font-medium uppercase tracking-wider text-slate-400">
        {data.type}
      </div>
    </div>
  );
}

function CubeNode({ data }: { data: ArchNodeData }) {
  return (
    <div className="relative flex flex-col items-center">
      <NodeHandles color={data.color} />
      <NodeLabel data={data} />
      <div
        className="node-shell flex size-16 items-center justify-center rounded-xl"
        style={{
          background: `linear-gradient(135deg, ${data.color}, ${data.color}88)`,
          boxShadow: `0 6px 16px ${data.color}44`,
        }}
      >
        <Cpu className="size-6 text-white" />
      </div>
      <div className="node-type mt-1 text-[8px] font-medium uppercase tracking-wider text-slate-400">
        {data.type}
      </div>
    </div>
  );
}

function SphereNode({ data }: { data: ArchNodeData }) {
  return (
    <div className="relative flex flex-col items-center">
      <NodeHandles color={data.color} />
      <div className="node-label mb-1 max-w-[132px] text-center text-[10px] font-semibold leading-tight text-slate-800">
        {data.label}
      </div>
      <div
        className="node-shell flex size-14 items-center justify-center rounded-full"
        style={{
          background: `radial-gradient(circle at 35% 35%, ${data.color}, ${data.color}66)`,
          boxShadow: `0 6px 18px ${data.color}33`,
        }}
      >
        <Users className="size-5 text-white" />
      </div>
      <div className="node-type mt-1 text-[8px] font-medium uppercase tracking-wider text-slate-400">
        {data.type}
      </div>
    </div>
  );
}

function HexNode({ data }: { data: ArchNodeData }) {
  return (
    <div className="relative flex flex-col items-center">
      <NodeHandles color={data.color} />
      <div className="node-label mb-1 max-w-[132px] text-center text-[10px] font-semibold leading-tight text-slate-800">
        {data.label}
      </div>
      <div
        className="node-shell flex size-14 items-center justify-center"
        style={{
          background: `linear-gradient(135deg, ${data.color}, ${data.color}88)`,
          clipPath: "polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)",
          boxShadow: `0 6px 16px ${data.color}44`,
        }}
      >
        <Shield className="size-5 text-white" />
      </div>
      <div className="node-type mt-1 text-[8px] font-medium uppercase tracking-wider text-slate-400">
        {data.type}
      </div>
    </div>
  );
}

function NoteNode({ data }: { data: ArchNodeData }) {
  return (
    <div className="relative flex flex-col items-center">
      <NodeHandles color={data.color} />
      <div
        className="max-w-[180px] rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-left shadow-sm"
        style={{ borderLeft: `4px solid ${data.color}` }}
      >
        <div className="flex items-center gap-1.5">
          <StickyNote className="size-3 shrink-0 text-amber-700" />
          <span className="truncate text-[11px] font-semibold leading-tight text-slate-800">
            {data.label}
          </span>
        </div>
        {data.description && (
          <p className="mt-1 line-clamp-3 whitespace-pre-line text-[10px] leading-snug text-slate-600">
            {data.description}
          </p>
        )}
      </div>
      <div className="node-type mt-1 text-[8px] font-medium uppercase tracking-wider text-amber-700">
        {data.type}
      </div>
    </div>
  );
}

const nodeTypes: NodeTypes = {
  cylinder: CylinderNode,
  cube: CubeNode,
  sphere: SphereNode,
  hex: HexNode,
  note: NoteNode,
};

interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  error?: boolean;
}

interface ActivityEntry {
  id: string;
  time: string;
  text: string;
}

interface SavedBoard {
  boardKey: string;
  title: string;
  version: number;
  nodes: unknown[];
  edges: unknown[];
  activity: ActivityEntry[];
  updatedBy: string | null;
  updatedAt: string;
}

/** Save the board with optimistic concurrency. Throws `StudioError` on conflict (409). */
async function saveBoardRequest(args: {
  nodes: unknown[];
  edges: unknown[];
  activity: ActivityEntry[];
  expectedVersion: number;
}): Promise<SavedBoard> {
  return (
    await studioFetch<{ board: SavedBoard }>("/api/sysadmin/brainstorm", {
      method: "PUT",
      body: {
        expectedVersion: args.expectedVersion,
        title: undefined,
        nodes: args.nodes,
        edges: args.edges,
        activity: args.activity,
      },
    })
  ).board;
}

const WELCOME_MESSAGE: ChatMessage = {
  role: "assistant",
  text: "Ask about this board. Answers are computed server-side from the board; when an LLM key is configured, the server model answers using the board as context.",
};

const VALID_SHAPES: ArchNodeData["shape"][] = [
  "cylinder",
  "cube",
  "sphere",
  "hex",
  "note",
];

function normalizeBoardNode(raw: unknown, index: number): Node {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rawData = (r.data && typeof r.data === "object" ? r.data : {}) as Partial<ArchNodeData>;
  const id = typeof r.id === "string" && r.id ? r.id : `node-${index}`;
  const requested =
    typeof rawData.shape === "string"
      ? rawData.shape
      : typeof r.type === "string"
        ? r.type
        : "cube";
  const shape = (VALID_SHAPES as string[]).includes(requested)
    ? (requested as ArchNodeData["shape"])
    : "cube";
  const rawPos = (r.position && typeof r.position === "object" ? r.position : {}) as {
    x?: unknown;
    y?: unknown;
  };
  const position = {
    x:
      typeof rawPos.x === "number" && Number.isFinite(rawPos.x)
        ? rawPos.x
        : 120 + (index % 4) * 40,
    y:
      typeof rawPos.y === "number" && Number.isFinite(rawPos.y)
        ? rawPos.y
        : 120 + (index % 4) * 40,
  };
  const data: ArchNodeData = {
    label: typeof rawData.label === "string" ? rawData.label : id,
    type: typeof rawData.type === "string" ? rawData.type : "Component",
    layer: typeof rawData.layer === "string" ? rawData.layer : "cloud",
    tech: typeof rawData.tech === "string" ? rawData.tech : undefined,
    description:
      typeof rawData.description === "string" ? rawData.description : undefined,
    constraints:
      typeof rawData.constraints === "string" ? rawData.constraints : undefined,
    shape,
    color: typeof rawData.color === "string" ? rawData.color : NODE_COLORS[0],
  };
  return { id, type: shape, position, data };
}

function normalizeBoardEdge(raw: unknown, index: number): Edge | null {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const source = typeof r.source === "string" ? r.source : "";
  const target = typeof r.target === "string" ? r.target : "";
  if (!source || !target) return null;
  const style =
    r.style && typeof r.style === "object" ? (r.style as CSSProperties) : undefined;
  return {
    id:
      typeof r.id === "string" && r.id
        ? r.id
        : `edge-${index}-${source}-${target}`,
    source,
    target,
    ...(typeof r.label === "string" ? { label: r.label } : {}),
    ...(style ? { style } : {}),
  };
}

function serializeBoardNode(n: Node) {
  const d = (n.data ?? {}) as Partial<ArchNodeData>;
  return {
    id: n.id,
    type: n.type ?? d.shape ?? "cube",
    position: { x: Math.round(n.position.x), y: Math.round(n.position.y) },
    data: {
      label: d.label ?? "",
      type: d.type ?? "Component",
      layer: d.layer ?? "cloud",
      ...(d.tech !== undefined ? { tech: d.tech } : {}),
      ...(d.description !== undefined ? { description: d.description } : {}),
      ...(d.constraints !== undefined ? { constraints: d.constraints } : {}),
      shape: d.shape ?? "cube",
      color: d.color ?? NODE_COLORS[0],
    },
  };
}

function serializeBoardEdge(e: Edge) {
  return {
    id: e.id,
    source: e.source,
    target: e.target,
    ...(e.label !== undefined ? { label: e.label } : {}),
    ...(e.style ? { style: e.style } : {}),
  };
}

function buildBoardPayload(
  nodes: Node[],
  edges: Edge[],
  activity: ActivityEntry[]
) {
  return {
    nodes: nodes.map(serializeBoardNode),
    edges: edges.map(serializeBoardEdge),
    activity: activity.slice(0, 40),
  };
}

// `requestData` removed — envelope parsing now lives in the authoritative
// studioClient (src/lib/studio/studioClient.ts). Brainstorm read/save go
// through `studioFetch` with explicit version-based optimistic concurrency.

import { studioFetch, StudioError } from "@/lib/studio/studioClient";
import { StudioAssistant } from "@/components/cejos/studio/StudioAssistant";
import { useStudioEvents } from "@/components/cejos/studio/hooks/useStudioEvents";

/** Load the saved board (or `null`). `null` means nothing has been saved yet. */
async function fetchSavedBoard(signal?: AbortSignal): Promise<{ board: SavedBoard | null }> {
  return studioFetch<{ board: SavedBoard | null }>("/api/sysadmin/brainstorm", {
    method: "GET",
    signal,
  });
}

// ── Layer legend ─────────────────────────────────────────────────
function LayerLegend({ nodes }: { nodes: Node[] }) {
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const n of nodes) {
      const layer = (n.data as ArchNodeData)?.layer ?? "other";
      map.set(layer, (map.get(layer) ?? 0) + 1);
    }
    return map;
  }, [nodes]);

  const ordered = [
    ...LAYER_ORDER.filter((l) => counts.has(l)),
    ...[...counts.keys()].filter((l) => !LAYER_ORDER.includes(l)),
  ];

  return (
    <div className="pointer-events-none absolute left-4 top-4 z-10 hidden rounded-2xl border border-slate-200 bg-white/90 p-3 shadow-[0_12px_32px_-24px_rgba(15,23,42,0.4)] backdrop-blur md:block">
      <p className="mb-2 font-mono text-[9px] font-medium uppercase tracking-[0.16em] text-slate-400">
        Layers · {nodes.length} node{nodes.length === 1 ? "" : "s"}
      </p>
      {ordered.length === 0 && (
        <p className="text-[11px] text-slate-400">No components yet</p>
      )}
      {ordered.map((label) => (
        <div key={label} className="flex items-center gap-2 py-0.5">
          <span
            className="size-2.5 shrink-0 rounded-full"
            style={{ background: LAYER_COLORS[label] ?? "#94a3b8" }}
          />
          <span className="w-20 text-[11px] text-slate-600">{label}</span>
          <span className="font-mono text-[10px] tabular-nums text-slate-400">
            {counts.get(label) ?? 0}
          </span>
        </div>
      ))}
    </div>
  );
}

// ── Canvas ───────────────────────────────────────────────────────
function BrainstormCanvas() {
  const reactFlow = useReactFlow();
  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [showAssistant, setShowAssistant] = useState(false);
  const [showLabels, setShowLabels] = useState(true);
  const [showFlows, setShowFlows] = useState(true);
  const [showHighlights, setShowHighlights] = useState(false);
  const [showActivity, setShowActivity] = useState(false);
  const [showFileMenu, setShowFileMenu] = useState(false);
  const [showConnect, setShowConnect] = useState(false);
  const [connectFrom, setConnectFrom] = useState("");
  const [connectTo, setConnectTo] = useState("");
  const [search, setSearch] = useState("");
  const [showVisual, setShowVisual] = useState(false);
  const [activityLog, setActivityLog] = useState<ActivityEntry[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);
  const [assistantMode, setAssistantMode] = useState<"llm" | "deterministic" | null>(null);
  const [assistantNote, setAssistantNote] = useState<string | null>(null);

  const [boardStatus, setBoardStatus] = useState<"loading" | "ready" | "error">("loading");
  const [boardError, setBoardError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  /** Bumped when a 409 conflict is detected; the conflict banner is shown. */
  const [conflict, setConflict] = useState<{
    serverVersion: number | null;
    serverUpdatedAt: string | null;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const lastSavedRef = useRef<string>("");
  /**
   * The version the client last read or wrote. Used as `expectedVersion`
   * on the next save. A 409 means the server version is ahead of this value.
   */
  const lastVersionRef = useRef<number>(-1);
  /**
   * Monotonic token for in-flight saves. An autosave triggered before a
   * slower manual save completes must NOT overwrite the manual save's
   * success indicator — the sequence check catches this.
   */
  const saveSeqRef = useRef(0);

  const logActivity = useCallback((text: string) => {
    const time = new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    setActivityLog((prev) =>
      [
        { id: `act-${Date.now()}-${prev.length}`, time, text },
        ...prev,
      ].slice(0, 40)
    );
  }, []);

  const loadBoard = useCallback(async () => {
    setBoardStatus("loading");
    setBoardError(null);
    setConflict(null);
    try {
      const data = await fetchSavedBoard();
      const board = data.board;
      if (board) {
        const loadedNodes = Array.isArray(board.nodes)
          ? board.nodes.map(normalizeBoardNode)
          : [];
        const loadedEdges = Array.isArray(board.edges)
          ? board.edges
              .map(normalizeBoardEdge)
              .filter((edge): edge is Edge | null => edge !== null)
              .map((edge) => edge as Edge)
          : [];
        const loadedActivity = Array.isArray(board.activity)
          ? board.activity.slice(0, 40)
          : [];
        lastSavedRef.current = JSON.stringify(
          buildBoardPayload(loadedNodes, loadedEdges, loadedActivity)
        );
        lastVersionRef.current = board.version;
        setNodes(loadedNodes);
        setEdges(loadedEdges);
        setActivityLog(loadedActivity);
      } else {
        lastSavedRef.current = JSON.stringify(buildBoardPayload([], [], []));
        lastVersionRef.current = -1;
      }
      setBoardStatus("ready");
      setSaveStatus("idle");
    } catch (err) {
      setBoardStatus("error");
      setBoardError(err instanceof Error ? err.message : "Failed to load the saved board");
    }
  }, [setNodes, setEdges]);

  useEffect(() => {
    void loadBoard();
  }, [loadBoard]);

  // Phase 5 — cross-client board refresh. When ANOTHER admin saves the board,
  // the brainstorm route emits `brainstorm.board.updated`; this canvas listens
  // and silently reloads — but ONLY when the local canvas is clean, so an
  // in-progress edit is never clobbered. A dirty local canvas keeps its edits;
  // the existing 409 conflict flow surfaces the divergence on the next save.
  const isDirty = useMemo(
    () => JSON.stringify(buildBoardPayload(nodes, edges, activityLog)) !== lastSavedRef.current,
    [nodes, edges, activityLog]
  );
  // Refs mirror the guards so the (register-once) event handler always reads
  // current values instead of a stale closure.
  const isDirtyRef = useRef(isDirty);
  isDirtyRef.current = isDirty;
  const conflictRef = useRef(conflict);
  conflictRef.current = conflict;
  const saveStatusRef = useRef(saveStatus);
  saveStatusRef.current = saveStatus;

  useStudioEvents(
    useMemo(
      () => ({
        "brainstorm.board.updated": () => {
          // Never reload over unsaved local edits, an active conflict, or an
          // in-flight save.
          if (isDirtyRef.current) return;
          if (conflictRef.current) return;
          if (saveStatusRef.current === "saving") return;
          void loadBoard();
        },
      }),
      [loadBoard]
    )
  );

  /**
   * Save with optimistic concurrency. `force` bypasses the version check
   * (explicit user overwrite). Returns `true` when a save was written.
   */
  const saveBoard = useCallback(
    async (force: boolean) => {
      if (boardStatus !== "ready") return;
      const payload = buildBoardPayload(nodes, edges, activityLog);
      const serialized = JSON.stringify(payload);
      if (!force && serialized === lastSavedRef.current) return;

      const expectedVersion = force ? -1 : lastVersionRef.current;
      const seq = ++saveSeqRef.current;
      setSaveStatus("saving");
      setSaveError(null);
      try {
        const board = await saveBoardRequest({
          nodes: payload.nodes,
          edges: payload.edges,
          activity: payload.activity,
          expectedVersion,
        });
        // A slower earlier save may have completed after this one started;
        // only the latest in-flight save may write to state.
        if (seq !== saveSeqRef.current) return;
        lastSavedRef.current = serialized;
        lastVersionRef.current = board.version;
        setSaveStatus("saved");
        setConflict(null);
      } catch (err) {
        if (seq !== saveSeqRef.current) return;
        const studioErr = err instanceof StudioError ? err : null;
        if (studioErr?.isConflict) {
          // Stale write rejected — local edits are preserved; surface conflict UI.
          const details = studioErr.details as { serverVersion?: number } | undefined;
          setConflict({
            serverVersion: details?.serverVersion ?? null,
            serverUpdatedAt: null,
          });
          setSaveStatus("error");
          setSaveError("The board was updated by another administrator. Reload or overwrite.");
        } else {
          setSaveStatus("error");
          setSaveError(err instanceof Error ? err.message : "Failed to save the board");
        }
      }
    },
    [boardStatus, nodes, edges, activityLog]
  );

  // Auto-save edits (debounced) once the saved board has been loaded. While
  // the load failed, edits are never written so the saved board cannot be
  // overwritten by an empty canvas.
  useEffect(() => {
    if (boardStatus !== "ready" || conflict) return;
    const serialized = JSON.stringify(buildBoardPayload(nodes, edges, activityLog));
    if (serialized === lastSavedRef.current) return;
    const timer = window.setTimeout(() => {
      void saveBoard(false);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [boardStatus, nodes, edges, activityLog, saveBoard, conflict]);

  const hasUnsavedChanges =
    boardStatus === "ready" &&
    JSON.stringify(buildBoardPayload(nodes, edges, activityLog)) !== lastSavedRef.current;

  /** Best-effort flush of unsaved edits on tab close. Fire-and-forget. */
  useEffect(() => {
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (boardStatus === "ready" && hasUnsavedChanges && !conflict) {
        event.preventDefault();
        // Synchronous save attempt (no await; browser closes the tab).
        void saveBoard(false);
      }
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [boardStatus, hasUnsavedChanges, conflict, saveBoard]);

  const onConnect = useCallback(
    (params: Connection) => {
      setEdges((eds) => addEdge(params, eds));
      const src = nodes.find((n) => n.id === params.source)?.data as
        | ArchNodeData
        | undefined;
      const dst = nodes.find((n) => n.id === params.target)?.data as
        | ArchNodeData
        | undefined;
      logActivity(
        `Connected ${src?.label ?? params.source} → ${dst?.label ?? params.target}`
      );
    },
    [setEdges, nodes, logActivity]
  );

  const onNodesDelete = useCallback(
    (deleted: Node[]) => {
      for (const node of deleted) {
        const data = node.data as ArchNodeData;
        logActivity(`Deleted component "${data.label ?? node.id}"`);
      }
      setSelectedNodeId((id) =>
        id && deleted.some((node) => node.id === id) ? null : id
      );
    },
    [logActivity]
  );

  const onEdgesDelete = useCallback(
    (deleted: Edge[]) => {
      logActivity(
        `Removed ${deleted.length} connection${deleted.length === 1 ? "" : "s"}`
      );
    },
    [logActivity]
  );

  const selectedNode = useMemo(
    () => nodes.find((n) => n.id === selectedNodeId) ?? null,
    [nodes, selectedNodeId]
  );
  const selectedData = selectedNode?.data as ArchNodeData | undefined;

  const matchedIds = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return null;
    const ids = new Set<string>();
    for (const n of nodes) {
      const d = n.data as ArchNodeData;
      const haystack = [d.label, d.type, d.layer, d.tech, d.description, d.constraints]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (haystack.includes(q)) ids.add(n.id);
    }
    return ids;
  }, [nodes, search]);

  const displayNodes = useMemo(
    () =>
      nodes.map((n) => {
        const d = n.data as ArchNodeData;
        const dimmed = matchedIds !== null && !matchedIds.has(n.id);
        const highlighted = showHighlights && Boolean(d.constraints);
        return {
          ...n,
          style: { ...n.style, opacity: dimmed ? 0.2 : 1 },
          className: highlighted ? "brainstorm-highlight" : undefined,
        };
      }),
    [nodes, matchedIds, showHighlights]
  );

  const displayEdges = useMemo(
    () => edges.map((e) => ({ ...e, animated: showFlows })),
    [edges, showFlows]
  );

  // ⌘K / Ctrl+K focuses search
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages, showAssistant]);

  const handleAddComponent = () => {
    const id = `n-${Date.now()}`;
    let position = { x: 420 + (nodes.length % 5) * 28, y: 300 };
    if (typeof window !== "undefined") {
      try {
        position = reactFlow.screenToFlowPosition({
          x: window.innerWidth / 2 + (nodes.length % 5) * 24,
          y: window.innerHeight / 2,
        });
      } catch {
        // keep the fallback position if the viewport is not ready
      }
    }
    const newNode: Node = {
      id,
      type: "cube",
      position,
      data: {
        label: "New Component",
        type: "Service",
        layer: "cloud",
        tech: "Add tech stack",
        description: "Describe this component",
        constraints: "Define constraints",
        shape: "cube",
        color: "#0d9488",
      },
    };
    setNodes((nds) => [...nds, newNode]);
    setSelectedNodeId(id);
    logActivity(`Added component "${String(newNode.data.label)}"`);
  };

  const handleAddNote = () => {
    const id = `note-${Date.now()}`;
    const offset = nodes.length % 5;
    let position = { x: 320 + offset * 32, y: 180 + offset * 24 };
    if (typeof window !== "undefined") {
      try {
        position = reactFlow.screenToFlowPosition({
          x: window.innerWidth / 2 - 90 + offset * 28,
          y: window.innerHeight / 2 - 40 + offset * 20,
        });
      } catch {
        // keep the fallback position if the viewport is not ready
      }
    }
    const newNode: Node = {
      id,
      type: "note",
      position,
      data: {
        label: "New Note",
        type: "Note",
        layer: "notes",
        description: "Write the note in Component Properties, then link it to a component.",
        shape: "note",
        color: "#d97706",
      },
    };
    setNodes((nds) => [...nds, newNode]);
    setSelectedNodeId(id);
    logActivity('Added note "New Note"');
  };

  const handleAddConnection = () => {
    if (!connectFrom || !connectTo || connectFrom === connectTo) return;
    const newEdge: Edge = {
      id: `e-${Date.now()}`,
      source: connectFrom,
      target: connectTo,
      label: "link",
      style: { stroke: "#64748b", strokeWidth: 1.8 },
    };
    setEdges((eds) => addEdge(newEdge, eds));
    const src = nodes.find((n) => n.id === connectFrom)?.data as
      | ArchNodeData
      | undefined;
    const dst = nodes.find((n) => n.id === connectTo)?.data as
      | ArchNodeData
      | undefined;
    logActivity(
      `Connected ${src?.label ?? connectFrom} → ${dst?.label ?? connectTo}`
    );
    setShowConnect(false);
    setConnectFrom("");
    setConnectTo("");
  };

  const handleExport = () => {
    const board = {
      version: 1,
      exportedAt: new Date().toISOString(),
      nodes,
      edges,
    };
    const blob = new Blob([JSON.stringify(board, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "brainstorm-board.json";
    anchor.click();
    URL.revokeObjectURL(url);
    setShowFileMenu(false);
    logActivity(`Exported board (${nodes.length} nodes, ${edges.length} edges)`);
  };

  const handleImport = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as {
          nodes?: unknown;
          edges?: unknown;
        };
        if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
          throw new Error("Board file needs nodes and edges arrays");
        }
        setNodes(parsed.nodes.map(normalizeBoardNode));
        setEdges(
          parsed.edges
            .map(normalizeBoardEdge)
            .filter((edge): edge is Edge => edge !== null)
        );
        setSelectedNodeId(null);
        setShowFileMenu(false);
        logActivity(
          `Imported board (${parsed.nodes.length} nodes, ${parsed.edges.length} edges)`
        );
        window.setTimeout(
          () => void reactFlow.fitView({ padding: 0.18, duration: 300 }),
          50
        );
      } catch {
        setShowFileMenu(false);
        logActivity("Import failed — file is not a valid board JSON export");
      }
    };
    reader.readAsText(file);
  };

  const handleClear = () => {
    setNodes([]);
    setEdges([]);
    setSelectedNodeId(null);
    setShowFileMenu(false);
    logActivity("Cleared all components and connections");
  };

  const focusFirstMatch = () => {
    if (!matchedIds || matchedIds.size === 0) return;
    const first = nodes.find((n) => matchedIds.has(n.id));
    if (!first) return;
    setSelectedNodeId(first.id);
    void reactFlow.fitView({
      nodes: [{ id: first.id }],
      padding: 0.8,
      duration: 300,
    });
  };

  const updateNodeData = (id: string, patch: Partial<ArchNodeData>) => {
    setNodes((nds) =>
      nds.map((n) => (n.id === id ? { ...n, data: { ...n.data, ...patch } } : n))
    );
  };

  const updateNodeShape = (id: string, shape: ArchNodeData["shape"]) => {
    setNodes((nds) =>
      nds.map((n) =>
        n.id === id ? { ...n, type: shape, data: { ...n.data, shape } } : n
      )
    );
  };

  const deleteSelected = () => {
    if (!selectedNode) return;
    setNodes((nds) => nds.filter((n) => n.id !== selectedNode.id));
    setEdges((eds) =>
      eds.filter(
        (e) => e.source !== selectedNode.id && e.target !== selectedNode.id
      )
    );
    logActivity(`Deleted component "${selectedData?.label ?? selectedNode.id}"`);
    setSelectedNodeId(null);
  };

  const sendChat = async () => {
    const question = chatInput.trim();
    if (!question || chatBusy) return;
    const history = chatMessages
      .filter((msg) => !msg.error)
      .slice(-12)
      .map((msg) => ({ role: msg.role, content: msg.text }));
    setChatMessages((prev) => [...prev, { role: "user", text: question }]);
    setChatInput("");
    setChatBusy(true);
    try {
      const data = await studioFetch<{
        mode: "llm" | "deterministic";
        model: string | null;
        answer: string;
        note?: string;
      }>("/api/sysadmin/brainstorm/assistant", {
        method: "POST",
        body: {
          question,
          nodes: nodes.map((node) => {
            const d = node.data as ArchNodeData;
            return {
              id: node.id,
              label: d.label,
              type: d.type,
              layer: d.layer,
              tech: d.tech,
              description: d.description,
              constraints: d.constraints,
            };
          }),
          edges: edges.map((edge) => ({
            source: edge.source,
            target: edge.target,
          })),
          selectedNodeId: selectedNode?.id ?? null,
          history,
        },
      });
      setAssistantMode(data.mode);
      setAssistantNote(
        data.mode === "llm"
          ? data.model
            ? `Answered by configured LLM (${data.model}).`
            : "Answered by configured LLM."
          : (data.note ??
              "RAG_LLM_API_KEY is not configured; this answer was computed from the board data only.")
      );
      setChatMessages((prev) => [
        ...prev,
        { role: "assistant", text: data.answer },
      ]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: `Assistant unavailable: ${
            err instanceof Error ? err.message : "request failed"
          }`,
          error: true,
        },
      ]);
    } finally {
      setChatBusy(false);
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      {/* ── Top Toolbar ── */}
      <div className="studio-glass z-20 flex shrink-0 flex-wrap items-center gap-1 border-b border-slate-200/80 px-2 py-2 sm:px-3 [&>*]:shrink-0">
        {/* File menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowFileMenu((v) => !v);
              setShowConnect(false);
            }}
            aria-expanded={showFileMenu}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
          >
            <File className="size-3.5" />
            <span>File</span>
          </button>
          {showFileMenu && (
            <div className="absolute left-0 top-full z-30 mt-1.5 w-52 rounded-xl border border-slate-200 bg-white p-1 shadow-[0_18px_40px_-20px_rgba(15,23,42,0.35)]">
              <button
                type="button"
                onClick={handleExport}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-slate-700 hover:bg-slate-50"
              >
                <Download className="size-3.5 text-slate-400" />
                Export board JSON
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-slate-700 hover:bg-slate-50"
              >
                <Upload className="size-3.5 text-slate-400" />
                Import board JSON
              </button>
              <div className="my-1 h-px bg-slate-100" />
              <button
                type="button"
                onClick={handleClear}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-xs text-rose-600 hover:bg-rose-50"
              >
                <Trash className="size-3.5" />
                Clear board
              </button>
            </div>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImport}
            className="hidden"
          />
        </div>

        <button
          type="button"
          onClick={() => void saveBoard(false)}
          disabled={
            boardStatus !== "ready" ||
            saveStatus === "saving" ||
            !hasUnsavedChanges
          }
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
        >
          {saveStatus === "saving" ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : saveStatus === "saved" && !hasUnsavedChanges ? (
            <Check className="size-3.5 text-emerald-600" />
          ) : (
            <Save className="size-3.5" />
          )}
          <span>
            {saveStatus === "saving"
              ? "Saving…"
              : saveStatus === "saved" && !hasUnsavedChanges
                ? "Saved"
                : "Save"}
          </span>
        </button>

        <button
          type="button"
          onClick={handleAddComponent}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <Plus className="size-3.5" />
          <span>Add Component</span>
        </button>

        <button
          type="button"
          onClick={handleAddNote}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-amber-50 hover:text-amber-800"
        >
          <StickyNote className="size-3.5" />
          <span>Add Note</span>
        </button>

        {/* Add connection popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setShowConnect((v) => !v);
              setShowFileMenu(false);
            }}
            aria-expanded={showConnect}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
              showConnect
                ? "bg-teal-50 text-teal-700 ring-1 ring-teal-200"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
            }`}
          >
            <LinkIcon className="size-3.5" />
            <span>Add Connection</span>
          </button>
          {showConnect && (
            <div className="absolute left-0 top-full z-30 mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-3 shadow-[0_18px_40px_-20px_rgba(15,23,42,0.35)]">
              <p className="mb-2 text-[11px] font-semibold text-slate-800">
                New connection
              </p>
              <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-400">
                From
              </label>
              <select
                value={connectFrom}
                onChange={(e) => setConnectFrom(e.target.value)}
                className="mb-2 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-teal-400 focus:bg-white"
              >
                <option value="">Select source…</option>
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {(n.data as ArchNodeData).label}
                  </option>
                ))}
              </select>
              <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-400">
                To
              </label>
              <select
                value={connectTo}
                onChange={(e) => setConnectTo(e.target.value)}
                className="mb-3 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-teal-400 focus:bg-white"
              >
                <option value="">Select target…</option>
                {nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {(n.data as ArchNodeData).label}
                  </option>
                ))}
              </select>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowConnect(false);
                    setConnectFrom("");
                    setConnectTo("");
                  }}
                  className="rounded-lg px-2.5 py-1.5 text-xs text-slate-500 hover:bg-slate-100"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleAddConnection}
                  disabled={!connectFrom || !connectTo || connectFrom === connectTo}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Connect
                </button>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => void reactFlow.fitView({ padding: 0.18, duration: 300 })}
          className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
        >
          <ZoomIn className="size-3.5" />
          <span>Zoom to Fit</span>
        </button>

        <div className="mx-1 h-5 w-px bg-slate-200" />

        <button
          type="button"
          onClick={() => setShowLabels((v) => !v)}
          aria-pressed={showLabels}
          className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
            showLabels
              ? "border-teal-200 bg-teal-50 text-teal-700"
              : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
          }`}
        >
          <Tag className="size-3.5" />
          <span>Labels</span>
        </button>
        <button
          type="button"
          onClick={() => setShowFlows((v) => !v)}
          aria-pressed={showFlows}
          className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
            showFlows
              ? "border-violet-200 bg-violet-50 text-violet-700"
              : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
          }`}
        >
          <Activity className="size-3.5" />
          <span>Flows</span>
        </button>
        <button
          type="button"
          onClick={() => setShowHighlights((v) => !v)}
          aria-pressed={showHighlights}
          className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
            showHighlights
              ? "border-amber-200 bg-amber-50 text-amber-700"
              : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
          }`}
        >
          <Sparkles className="size-3.5" />
          <span>Highlights</span>
        </button>
        <button
          type="button"
          onClick={() => setShowActivity((v) => !v)}
          aria-pressed={showActivity}
          className={`flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
            showActivity
              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
              : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50"
          }`}
        >
          <Clock className="size-3.5" />
          <span>Activity log</span>
          <span className="rounded-full bg-slate-100 px-1.5 font-mono text-[9px] tabular-nums text-slate-500">
            {activityLog.length}
          </span>
        </button>

        <div className="ml-auto flex w-full items-center gap-2 sm:w-auto">
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-1.5 focus-within:border-teal-400 focus-within:bg-white sm:flex-none">
            <Search className="size-3 text-slate-400" />
            <input
              ref={searchRef}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") focusFirstMatch();
                if (e.key === "Escape") setSearch("");
              }}
              placeholder="Search components…"
              aria-label="Search components"
              className="min-w-0 flex-1 bg-transparent text-xs text-slate-700 outline-none placeholder:text-slate-400 sm:w-44"
            />
            {search ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="size-3" />
              </button>
            ) : (
              <kbd className="rounded bg-white px-1.5 py-0.5 font-mono text-[9px] text-slate-400 ring-1 ring-slate-200">
                ⌘K
              </kbd>
            )}
          </div>
          {matchedIds && (
            <span className="font-mono text-[10px] tabular-nums text-slate-500">
              {matchedIds.size} match{matchedIds.size === 1 ? "" : "es"}
            </span>
          )}
        </div>
      </div>

      {/* ── Main area ── */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Studio-wide evidence-grounded assistant (Workstream B).
            Replaces the previous board-scoped assistant; the existing local
            board assistant (showAssistant toggle) is now wired to the same
            /api/sysadmin/studio-context endpoint so it gains cross-workspace
            context. Kept as-is for board-scoped use. */}
        <StudioAssistant
          workspace="brainstorm"
          selectedEntity={selectedNode?.id ?? null}
        />

        {/* Canvas */}
        <div
          className={`brainstorm-canvas relative min-h-0 flex-1 ${
            showLabels ? "" : "brainstorm-labels-off"
          }`}
        >
          <ReactFlow
            nodes={displayNodes}
            edges={displayEdges}
            className="h-full w-full"
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            connectionMode={ConnectionMode.Loose}
            onNodesDelete={onNodesDelete}
            onEdgesDelete={onEdgesDelete}
            onNodeClick={(_, node) => setSelectedNodeId(node.id)}
            onPaneClick={() => setSelectedNodeId(null)}
            nodeTypes={nodeTypes}
            fitView
            fitViewOptions={{ padding: 0.18 }}
            minZoom={0.2}
            maxZoom={2.5}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={22}
              size={1}
              color="#CBD5E1"
            />
            <Controls
              position="top-right"
              showInteractive={false}
              className="!shadow-sm"
            />
            <MiniMap
              position="bottom-right"
              className="!bg-white"
              nodeColor={(n) => (n.data as ArchNodeData)?.color ?? "#94a3b8"}
              maskColor="rgba(241, 245, 249, 0.82)"
              nodeStrokeWidth={2}
              pannable
              zoomable
            />
          </ReactFlow>

          {boardStatus === "loading" && (
            <div className="pointer-events-none absolute inset-0 z-[6] flex items-center justify-center bg-white/60 backdrop-blur-[1px]">
              <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-600 shadow-sm">
                <Loader2 className="size-3.5 animate-spin text-slate-400" />
                Loading saved board…
              </div>
            </div>
          )}

          {boardStatus === "error" && (
            <div
              role="alert"
              className="absolute left-2 right-2 top-2 z-30 mx-auto flex max-w-xl flex-wrap items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-800 shadow-sm sm:top-4"
            >
              <AlertTriangle className="size-4 shrink-0" />
              <span className="min-w-0 flex-1">
                Could not load the saved board
                {boardError ? ` — ${boardError}` : "."} Editing continues
                locally, but saving is paused so the saved board is not
                overwritten.
              </span>
              <button
                type="button"
                onClick={() => void loadBoard()}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 font-semibold text-rose-700 hover:bg-rose-100"
              >
                <RefreshCw className="size-3" />
                Retry
              </button>
            </div>
          )}

          {saveStatus === "error" && (
            <div
              role="alert"
              className="absolute left-2 right-2 top-16 z-30 mx-auto flex max-w-xl flex-wrap items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 shadow-sm sm:top-16"
            >
              <AlertTriangle className="size-4 shrink-0" />
              <span className="min-w-0 flex-1">
                Board not saved
                {saveError ? ` — ${saveError}` : "."}
              </span>
              <button
                type="button"
                onClick={() => void saveBoard(false)}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 font-semibold text-amber-800 hover:bg-amber-100"
              >
                <RefreshCw className="size-3" />
                Retry save
              </button>
            </div>
          )}

          {conflict && (
            <div
              role="alert"
              className="absolute left-2 right-2 top-16 z-30 mx-auto flex max-w-xl flex-wrap items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-900 shadow-sm sm:top-16"
            >
              <AlertTriangle className="size-4 shrink-0" />
              <span className="min-w-0 flex-1">
                {saveError ?? "Version conflict."} Your local edits are preserved but were not
                written.
                {conflict.serverVersion != null && (
                  <span className="ml-1 font-mono text-[10px] text-rose-600">
                    · server v{conflict.serverVersion}
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={() => void loadBoard()}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 font-semibold text-rose-700 hover:bg-rose-100"
              >
                <RefreshCw className="size-3" />
                Reload
              </button>
              <button
                type="button"
                onClick={() => void saveBoard(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-2.5 py-1.5 font-semibold text-white hover:bg-rose-700"
              >
                Overwrite
              </button>
            </div>
          )}

          {nodes.length === 0 && boardStatus === "ready" && (
            <div className="pointer-events-none absolute inset-0 z-[5] flex items-start justify-center p-3 pt-8 sm:items-center sm:p-6">
              <div className="pointer-events-auto w-full max-w-sm rounded-2xl border border-dashed border-slate-300 bg-white/95 p-4 text-center shadow-[0_18px_44px_-28px_rgba(15,23,42,0.35)] backdrop-blur sm:p-6">
                <div className="mx-auto mb-3 grid size-11 place-items-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-400">
                  <Box className="size-5" />
                </div>
                <p className="text-sm font-semibold text-slate-900">
                  Start a blank board
                </p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                  No components are seeded. Add a component or note, connect two
                  nodes using any handle, or import a board JSON from the File
                  menu.
                </p>
                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleAddComponent}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800"
                  >
                    <Plus className="size-3.5" />
                    Add Component
                  </button>
                  <button
                    type="button"
                    onClick={handleAddNote}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100"
                  >
                    <StickyNote className="size-3.5" />
                    Add Note
                  </button>
                </div>
              </div>
            </div>
          )}

          <LayerLegend nodes={nodes} />

          {/* Activity log panel */}
          {showActivity && (
            <div className="studio-scroll absolute right-2 top-14 z-20 max-h-[60%] w-[min(18rem,calc(100%-1rem))] overflow-y-auto rounded-2xl border border-slate-200 bg-white/95 p-3 shadow-[0_18px_40px_-22px_rgba(15,23,42,0.4)] backdrop-blur sm:right-4 sm:w-72">
              <div className="mb-2 flex items-center justify-between px-1">
                <p className="font-mono text-[9px] font-medium uppercase tracking-[0.16em] text-slate-400">
                  Activity log · saved with board
                </p>
                <button
                  type="button"
                  onClick={() => setShowActivity(false)}
                  aria-label="Close activity log"
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="size-3.5" />
                </button>
              </div>
              {activityLog.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 px-3 py-4 text-center text-[11px] leading-relaxed text-slate-500">
                  No edits yet. Drag nodes, connect handles, or use{" "}
                  <span className="font-medium text-slate-700">Add Component</span>{" "}
                  — actions appear here as you edit this board.
                </p>
              ) : (
                <div className="space-y-1">
                  {activityLog.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex items-start gap-2 rounded-lg px-2 py-1.5 text-[11px] text-slate-600 hover:bg-slate-50"
                    >
                      <span className="mt-0.5 font-mono text-[10px] tabular-nums text-slate-400">
                        {entry.time}
                      </span>
                      <span className="flex-1">{entry.text}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── Board assistant (bottom-left) ── */}
          {showAssistant && (
            <div className="absolute bottom-2 left-2 right-2 z-10 flex max-h-[55%] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/95 shadow-[0_18px_44px_-24px_rgba(15,23,42,0.45)] backdrop-blur sm:bottom-4 sm:left-4 sm:right-auto sm:w-80">
              <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <div className="flex size-6 items-center justify-center rounded-full bg-teal-50 text-teal-700 ring-1 ring-teal-100">
                    <MessageSquare className="size-3" />
                  </div>
                  <span className="text-xs font-semibold text-slate-900">
                    Board assistant
                  </span>
                  <span className="rounded-full bg-slate-100 px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-slate-500">
                    {chatBusy
                      ? "asking"
                      : assistantMode === "llm"
                        ? "llm"
                        : assistantMode === "deterministic"
                          ? "deterministic"
                          : "server"}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAssistant(false)}
                  aria-label="Close assistant"
                  className="text-slate-400 hover:text-slate-700"
                >
                  <X className="size-3.5" />
                </button>
              </div>

              {assistantNote && (
                <p className="border-b border-slate-100 bg-slate-50/70 px-3 py-1.5 text-[10px] leading-relaxed text-slate-500">
                  {assistantNote}
                </p>
              )}

              <div
                ref={chatScrollRef}
                className="studio-scroll min-h-0 max-h-32 space-y-2.5 overflow-y-auto p-3 sm:max-h-48"
              >
                {chatMessages.map((msg, i) => (
                  <div
                    key={i}
                    className={`whitespace-pre-line rounded-xl p-2.5 text-[11px] leading-relaxed ${
                      msg.role === "user"
                        ? "ml-8 bg-teal-50 text-teal-800"
                        : msg.error
                          ? "bg-rose-50 text-rose-700"
                          : "bg-slate-50 text-slate-600"
                    }`}
                  >
                    {msg.text}
                  </div>
                ))}
                {chatBusy && (
                  <div className="flex items-center gap-2 rounded-xl bg-slate-50 p-2.5 text-[11px] text-slate-500">
                    <Loader2 className="size-3 animate-spin" />
                    Asking the server…
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 border-t border-slate-100 p-2.5">
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void sendChat();
                    }
                  }}
                  placeholder="Ask about this board…"
                  aria-label="Ask the board assistant"
                  className="flex-1 bg-transparent text-xs text-slate-700 outline-none placeholder:text-slate-400"
                />
                <button
                  type="button"
                  onClick={() => void sendChat()}
                  disabled={!chatInput.trim() || chatBusy}
                  aria-label="Send message"
                  className="rounded-lg bg-slate-900 p-1.5 text-white transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {chatBusy ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Send className="size-3.5" />
                  )}
                </button>
              </div>
            </div>
          )}

          {!showAssistant && (
            <button
              type="button"
              onClick={() => setShowAssistant(true)}
              className="absolute bottom-2 left-2 z-10 rounded-xl border border-slate-200 bg-white p-2.5 text-slate-500 shadow-sm transition-colors hover:text-teal-700 sm:bottom-4 sm:left-4"
              title="Open board assistant"
              aria-label="Open board assistant"
            >
              <MessageSquare className="size-4" />
            </button>
          )}
        </div>

        {/* ── Right: Component Properties ── */}
        {selectedNode && selectedData ? (
          <div className="studio-scroll absolute inset-y-0 right-0 z-30 w-full max-w-xs overflow-y-auto border-l border-slate-200 bg-white shadow-[-12px_0_32px_-24px_rgba(15,23,42,0.4)] lg:static lg:z-auto lg:w-72 lg:max-w-none lg:shrink-0 lg:shadow-none">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white/95 px-4 py-3 backdrop-blur">
              <h2 className="text-sm font-semibold tracking-tight text-slate-900">
                Component Properties
              </h2>
              <button
                type="button"
                onClick={() => setSelectedNodeId(null)}
                aria-label="Close properties"
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-4 p-4">
              {/* Name */}
              <div>
                <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  Name
                </label>
                <input
                  value={selectedData.label}
                  onChange={(e) =>
                    updateNodeData(selectedNode.id, { label: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none transition-colors focus:border-teal-400 focus:bg-white"
                />
              </div>

              {/* Type */}
              <div>
                <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  Type
                </label>
                <select
                  value={selectedData.type}
                  onChange={(e) =>
                    updateNodeData(selectedNode.id, { type: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-teal-400 focus:bg-white"
                >
                  <option value="Plane">Plane</option>
                  <option value="Database">Database</option>
                  <option value="Service">Service</option>
                  <option value="Agent Runtime">Agent Runtime</option>
                  <option value="Governance">Governance</option>
                  <option value="Integration">Integration</option>
                  <option value="Actor">Actor</option>
                  <option value="Note">Note</option>
                </select>
              </div>

              {/* Layer */}
              <div>
                <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  Layer
                </label>
                <select
                  value={selectedData.layer}
                  onChange={(e) =>
                    updateNodeData(selectedNode.id, { layer: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 outline-none focus:border-teal-400 focus:bg-white"
                >
                  {LAYER_ORDER.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>

              {/* Tech */}
              {selectedData.tech && (
                <div>
                  <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-400">
                    Tech
                  </label>
                  <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-[11px] leading-relaxed text-slate-600">
                    {selectedData.tech}
                  </p>
                </div>
              )}

              {/* Description / note text */}
              <div>
                <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  {selectedData.shape === "note" ? "Note text" : "Description"}
                </label>
                <textarea
                  value={selectedData.description ?? ""}
                  onChange={(e) =>
                    updateNodeData(selectedNode.id, { description: e.target.value })
                  }
                  rows={3}
                  placeholder={
                    selectedData.shape === "note"
                      ? "Write this note…"
                      : "Describe this component…"
                  }
                  className="w-full resize-y rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs leading-relaxed text-slate-700 outline-none transition-colors focus:border-teal-400 focus:bg-white"
                />
              </div>

              {/* Constraints */}
              <div>
                <label className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-slate-400">
                  Constraints
                </label>
                <textarea
                  value={selectedData.constraints ?? ""}
                  onChange={(e) =>
                    updateNodeData(selectedNode.id, { constraints: e.target.value })
                  }
                  rows={2}
                  placeholder="Constraints or guardrails…"
                  className="w-full resize-y rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-900 outline-none transition-colors focus:border-amber-400 focus:bg-white"
                />
              </div>

              {/* Visual Properties */}
              <div>
                <button
                  type="button"
                  onClick={() => setShowVisual((v) => !v)}
                  aria-expanded={showVisual}
                  className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-wider text-slate-500 transition-colors hover:text-slate-900"
                >
                  <Layers className="size-3" />
                  <span>Visual Properties</span>
                </button>
                {showVisual && (
                  <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <p className="mb-2 text-[10px] text-slate-500">Accent color</p>
                    <div className="flex flex-wrap gap-2">
                      {NODE_COLORS.map((color) => (
                        <button
                          key={color}
                          type="button"
                          onClick={() => updateNodeData(selectedNode.id, { color })}
                          aria-label={`Set accent color ${color}`}
                          className={`size-6 rounded-full transition-transform hover:scale-110 ${
                            selectedData.color.toLowerCase() === color
                              ? "ring-2 ring-slate-900 ring-offset-2"
                              : ""
                          }`}
                          style={{ background: color }}
                        />
                      ))}
                    </div>
                    <p className="mb-2 mt-3 text-[10px] text-slate-500">
                      Shape
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(["cube", "cylinder", "sphere", "hex", "note"] as const).map(
                        (shape) => {
                          const active = selectedData.shape === shape;
                          return (
                            <button
                              key={shape}
                              type="button"
                              onClick={() =>
                                updateNodeShape(selectedNode.id, shape)
                              }
                              aria-pressed={active}
                              className={`rounded-lg border px-2 py-1.5 text-[10px] font-medium capitalize transition-colors ${
                                active
                                  ? "border-slate-900 bg-slate-900 text-white"
                                  : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900"
                              }`}
                            >
                              {shape}
                            </button>
                          );
                        }
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Delete */}
              <button
                type="button"
                onClick={deleteSelected}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 py-2.5 text-xs font-medium text-rose-700 transition-colors hover:bg-rose-100"
              >
                <Trash className="size-3.5" />
                Delete Component
              </button>
            </div>
          </div>
        ) : (
          <div className="hidden w-72 shrink-0 flex-col items-center justify-center border-l border-slate-200 bg-white/70 p-6 lg:flex">
            <div className="mb-3 flex size-12 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50">
              <Box className="size-5 text-slate-400" />
            </div>
            <p className="text-center text-xs leading-relaxed text-slate-500">
              Select a component on the canvas
              <br />
              to inspect and edit its properties
            </p>
            <div className="mt-5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-center">
              <p className="font-mono text-lg font-semibold tabular-nums text-slate-900">
                {nodes.length}
                <span className="mx-1 text-slate-300">·</span>
                {edges.length}
              </p>
              <p className="text-[10px] uppercase tracking-wider text-slate-400">
                nodes · connections
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function BrainstormPage() {
  return (
    <ReactFlowProvider>
      <BrainstormCanvas />
    </ReactFlowProvider>
  );
}
