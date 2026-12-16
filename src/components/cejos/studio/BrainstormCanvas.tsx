"use client";

import { useCallback, useMemo, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  ReactFlowProvider,
  useNodesState,
  useEdgesState,
  addEdge,
  Handle,
  Position,
  type Node,
  type Edge,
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
  GitBranch,
  Server,
  Search,
  MessageSquare,
  Send,
  X,
  Database,
  Globe,
  Cpu,
  Shield,
  Users,
  Zap,
  Box,
  Layers,
  Trash,
} from "lucide-react";
import { planes, divisions } from "@/lib/cejos/proposal-data";

// ── Node data types ─────────────────────────────────────────────
interface ArchNodeData {
  label: string;
  type: string;
  layer: string;
  tech?: string;
  description?: string;
  constraints?: string;
  shape: "cylinder" | "cube" | "sphere" | "hexagon";
  color: string;
  [key: string]: unknown;
}

// ── Custom 3D-style nodes ───────────────────────────────────────
function CylinderNode({ data }: { data: ArchNodeData }) {
  return (
    <div className="relative flex flex-col items-center">
      <Handle type="target" position={Position.Top} className="!size-2 !border-2 !border-background !bg-teal" />
      <Handle type="source" position={Position.Bottom} className="!size-2 !border-2 !border-background !bg-teal" />
      <div className="text-[10px] font-semibold text-foreground mb-1">{data.label}</div>
      <div
        className="relative w-16 h-20"
        style={{ perspective: "200px" }}
      >
        {/* Top ellipse */}
        <div
          className="absolute top-0 left-0 w-full h-6 rounded-[50%]"
          style={{
            background: data.color,
            filter: "brightness(1.2)",
          }}
        />
        {/* Body */}
        <div
          className="absolute top-3 left-0 w-full h-14 rounded-lg"
          style={{
            background: `linear-gradient(90deg, ${data.color}cc, ${data.color}88, ${data.color}cc)`,
            borderTop: "3px solid transparent",
            borderBottom: "3px solid transparent",
          }}
        />
        {/* Bottom ellipse */}
        <div
          className="absolute bottom-0 left-0 w-full h-6 rounded-[50%]"
          style={{ background: data.color, filter: "brightness(0.8)" }}
        />
      </div>
      <div className="text-[8px] text-muted mt-1">{data.type}</div>
    </div>
  );
}

function CubeNode({ data }: { data: ArchNodeData }) {
  return (
    <div className="relative flex flex-col items-center">
      <Handle type="target" position={Position.Top} className="!size-2 !border-2 !border-background !bg-violet" />
      <Handle type="source" position={Position.Bottom} className="!size-2 !border-2 !border-background !bg-violet" />
      <div className="text-[10px] font-semibold text-foreground mb-1">{data.label}</div>
      <div
        className="w-16 h-14 rounded-lg flex items-center justify-center"
        style={{
          background: `linear-gradient(135deg, ${data.color}, ${data.color}88)`,
          boxShadow: `0 4px 12px ${data.color}44`,
        }}
      >
        <Cpu className="size-6" style={{ color: "white" }} />
      </div>
      <div className="text-[8px] text-muted mt-1">{data.type}</div>
    </div>
  );
}

function SphereNode({ data }: { data: ArchNodeData }) {
  return (
    <div className="relative flex flex-col items-center">
      <Handle type="target" position={Position.Top} className="!size-2 !border-2 !border-background !bg-emerald" />
      <Handle type="source" position={Position.Bottom} className="!size-2 !border-2 !border-background !bg-emerald" />
      <div className="text-[10px] font-semibold text-foreground mb-1">{data.label}</div>
      <div
        className="w-14 h-14 rounded-full flex items-center justify-center"
        style={{
          background: `radial-gradient(circle at 35% 35%, ${data.color}, ${data.color}66)`,
          boxShadow: `0 4px 16px ${data.color}33`,
        }}
      >
        <Users className="size-5" style={{ color: "white" }} />
      </div>
      <div className="text-[8px] text-muted mt-1">{data.type}</div>
    </div>
  );
}

function HexNode({ data }: { data: ArchNodeData }) {
  return (
    <div className="relative flex flex-col items-center">
      <Handle type="target" position={Position.Top} className="!size-2 !border-2 !border-background !bg-amber" />
      <Handle type="source" position={Position.Bottom} className="!size-2 !border-2 !border-background !bg-amber" />
      <div className="text-[10px] font-semibold text-foreground mb-1">{data.label}</div>
      <div
        className="w-14 h-14 flex items-center justify-center"
        style={{
          background: `linear-gradient(135deg, ${data.color}, ${data.color}88)`,
          clipPath: "polygon(50% 0%, 100% 25%, 100% 75%, 50% 100%, 0% 75%, 0% 25%)",
          boxShadow: `0 4px 12px ${data.color}44`,
        }}
      >
        <Shield className="size-5" style={{ color: "white" }} />
      </div>
      <div className="text-[8px] text-muted mt-1">{data.type}</div>
    </div>
  );
}

const nodeTypes: NodeTypes = {
  cylinder: CylinderNode,
  cube: CubeNode,
  sphere: SphereNode,
  hex: HexNode,
};

// ── Initial nodes ───────────────────────────────────────────────
const initialNodes: Node[] = [
  {
    id: "n-control",
    type: "cube",
    position: { x: 350, y: 80 },
    data: {
      label: "Control Plane",
      type: "Plane",
      layer: "cloud",
      tech: "Axum, Agent Registry, OmniRoute",
      description: "Orchestrates agents, workflows, and model routing for all tenants",
      constraints: "No direct campus DB access",
      shape: "cube",
      color: "#8b5cf6",
    },
  },
  {
    id: "n-data",
    type: "cylinder",
    position: { x: 50, y: 280 },
    data: {
      label: "PostgreSQL + pgvector",
      type: "Database",
      layer: "data",
      tech: "Postgres 16, pgvector, RLS",
      description: "Per-tenant isolated data with strict tenant_id row-level security",
      constraints: "Zero cross-tenant access",
      shape: "cylinder",
      color: "#ef4444",
    },
  },
  {
    id: "n-exec",
    type: "cube",
    position: { x: 600, y: 100 },
    data: {
      label: "Execution Plane",
      type: "Plane",
      layer: "edge",
      tech: "Redis, FastAPI workers, Tailscale",
      description: "Campus-edge worker execution with outbound-only encrypted tunnel",
      constraints: "No inbound ports exposed",
      shape: "cube",
      color: "#2dd4bf",
    },
  },
  {
    id: "n-gateway",
    type: "hex",
    position: { x: 480, y: 280 },
    data: {
      label: "OmniRoute Gateway",
      type: "Service",
      layer: "intelligence",
      tech: "Task-based model routing, cost metering",
      description: "Routes to fast/cheap models for intent, strong reasoning for planning, independent verification",
      constraints: "Per-tenant token budget",
      shape: "hex",
      color: "#60a5fa",
    },
  },
  {
    id: "n-agents",
    type: "sphere",
    position: { x: 620, y: 420 },
    data: {
      label: "48 Logical Agents",
      type: "Agent Runtime",
      layer: "intelligence",
      tech: "AUTOPILOT core, 8 divisions",
      description: "One reusable runtime powering 48 logical agents across 8 campus divisions",
      constraints: "Policy engine gates all actions",
      shape: "sphere",
      color: "#34d399",
    },
  },
  {
    id: "n-policy",
    type: "hex",
    position: { x: 200, y: 460 },
    data: {
      label: "Policy Engine",
      type: "Governance",
      layer: "governance",
      tech: "JSONLogic, outbox relay, deadline ticker",
      description: "Deterministic LLM proposes / policy engine decides architecture",
      constraints: "Immutable meta-rule: PRINCIPAL + SYSADMIN quorum",
      shape: "hex",
      color: "#f59e0b",
    },
  },
  {
    id: "n-user",
    type: "sphere",
    position: { x: 780, y: 300 },
    data: {
      label: "Campus User",
      type: "Actor",
      layer: "user",
      tech: "Telegram bot, web workbench",
      description: "Students, faculty, HOD, Principal, SysAdmin access via role workbenches",
      shape: "sphere",
      color: "#60a5fa",
    },
  },
  {
    id: "n-gate",
    type: "cylinder",
    position: { x: 700, y: 520 },
    data: {
      label: "Gate Monitor",
      type: "Integration",
      layer: "edge",
      tech: "H0201 biometrics, punch debounce",
      description: "Campus gate access control with 300s duplicate-punch debounce",
      constraints: "No external network exposure",
      shape: "cylinder",
      color: "#f59e0b",
    },
  },
];

const initialEdges: Edge[] = [
  {
    id: "e1",
    source: "n-control",
    target: "n-data",
    label: "SQL",
    style: { stroke: "#ef4444", strokeDasharray: "4 4", strokeWidth: 2 },
  },
  {
    id: "e2",
    source: "n-control",
    target: "n-exec",
    label: "INTERNAL",
    style: { stroke: "#2dd4bf", strokeWidth: 2 },
  },
  {
    id: "e3",
    source: "n-exec",
    target: "n-gateway",
    label: "HTTP",
    style: { stroke: "#8b5cf6", strokeWidth: 2 },
  },
  {
    id: "e4",
    source: "n-gateway",
    target: "n-agents",
    label: "dispatch",
    style: { stroke: "#34d399", strokeWidth: 2 },
  },
  {
    id: "e5",
    source: "n-policy",
    target: "n-agents",
    label: "gates",
    style: { stroke: "#f59e0b", strokeWidth: 2 },
  },
  {
    id: "e6",
    source: "n-exec",
    target: "n-gate",
    label: "WEBSTORAGE",
    style: { stroke: "#f59e0b", strokeDasharray: "4 4", strokeWidth: 2 },
  },
  {
    id: "e7",
    source: "n-user",
    target: "n-exec",
    label: "API",
    style: { stroke: "#60a5fa", strokeWidth: 2 },
  },
  {
    id: "e8",
    source: "n-data",
    target: "n-policy",
    label: "config",
    style: { stroke: "#8b5cf6", strokeDasharray: "4 4", strokeWidth: 1.5 },
  },
];

// ── Layer legend ─────────────────────────────────────────────────
const layerLegend = [
  { label: "cloud", color: "#8b5cf6", count: 1 },
  { label: "edge", color: "#2dd4bf", count: 2 },
  { label: "data", color: "#ef4444", count: 1 },
  { label: "intelligence", color: "#34d399", count: 2 },
  { label: "governance", color: "#f59e0b", count: 1 },
  { label: "user", color: "#60a5fa", count: 1 },
];

// ── AI assistant messages ────────────────────────────────────────
const assistantMessages = [
  {
    role: "assistant" as const,
    text: "Hello! I can help you explore this UniversityOS architecture. I see a 3-plane topology with 48 logical agents, 5 kernel engines, and 6 reliability guards. What would you like to investigate?",
  },
  {
    role: "user" as const,
    text: "What are the Core v0.1 pilot agents?",
  },
  {
    role: "assistant" as const,
    text: "The 5 Core v0.1 pilot priorities are:\n\n1. Principal Executive (Administration)\n2. Academic Regulations (Academic)\n3. University Helpdesk (Student Services)\n4. Reporting & Analytics (Intelligence)\n5. Infrastructure (Infrastructure)\n\nThese 5 agents run on the single reusable AUTOPILOT runtime — not 5 separate models.",
  },
];

export default function BrainstormPage() {
  const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [showAssistant, setShowAssistant] = useState(true);
  const [chatInput, setChatInput] = useState("");

  const onConnect = useCallback(
    (params: any) => setEdges((eds) => addEdge(params, eds)),
    [setEdges]
  );

  const onNodeClick = useCallback(
    (_: React.MouseEvent, node: Node) => {
      setSelectedNode(node);
    },
    []
  );

  const onPaneClick = useCallback(() => {
    setSelectedNode(null);
  }, []);

  const selectedData = selectedNode?.data as ArchNodeData | undefined;

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* ── Top Toolbar ── */}
      <div className="h-11 shrink-0 border-b border-border bg-surface flex items-center gap-1 px-3 z-20 overflow-x-auto [&>*]:shrink-0">
        <button className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-foreground/70 hover:bg-surface-2 transition-colors">
          <File className="size-3.5" />
          <span>File</span>
        </button>
        <button className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-foreground/70 hover:bg-surface-2 transition-colors">
          <Plus className="size-3.5" />
          <span>Add Component</span>
        </button>
        <button className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-foreground/70 hover:bg-surface-2 transition-colors">
          <LinkIcon className="size-3.5" />
          <span>Add Connection</span>
        </button>
        <div className="w-px h-5 bg-border mx-1" />
        <button className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-foreground/70 hover:bg-surface-2 transition-colors">
          <ZoomIn className="size-3.5" />
          <span>Zoom to Fit</span>
        </button>
        <button className="flex items-center gap-1.5 rounded-md bg-teal/10 border border-teal/20 px-2.5 py-1.5 text-xs text-teal">
          <Tag className="size-3.5" />
          <span>Labels</span>
        </button>
        <button className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-foreground/70 hover:bg-surface-2 transition-colors">
          <Activity className="size-3.5" />
          <span>Flows</span>
          <span className="rounded-full bg-surface-2 text-muted text-[9px] px-1.5">1</span>
        </button>
        <button className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-rose/80 hover:bg-rose/10 transition-colors">
          <GitBranch className="size-3.5" />
          <span>Highlights</span>
          <span className="rounded-full bg-rose/10 text-rose text-[9px] px-1.5">1</span>
        </button>
        <button className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-foreground/70 hover:bg-surface-2 transition-colors">
          <Server className="size-3.5" />
          <span>MCP Logs</span>
          <span className="rounded-full bg-surface-2 text-muted text-[9px] px-1.5">1</span>
        </button>

        <div className="ml-auto flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-md bg-surface-2 border border-border px-3 py-1.5">
            <Search className="size-3 text-muted" />
            <span className="text-xs text-muted">Search…</span>
            <kbd className="rounded bg-background px-1.5 py-0.5 text-[9px] text-muted font-mono">
              ⌘K
            </kbd>
          </div>
        </div>
      </div>

      {/* ── Main area ── */}
      <div className="flex flex-1 overflow-hidden relative">
        {/* Canvas */}
        <div className="flex-1 relative min-h-0">
          <ReactFlowProvider>
            <ReactFlow
              nodes={nodes}
              edges={edges}
              className="w-full h-full"
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onNodeClick={onNodeClick}
              onPaneClick={onPaneClick}
              nodeTypes={nodeTypes}
              fitView
              fitViewOptions={{ padding: 0.15 }}
              minZoom={0.2}
              maxZoom={2.5}
              style={{
                backgroundColor: "var(--background)",
                backgroundImage:
                  "linear-gradient(rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.03) 1px, transparent 1px)",
                backgroundSize: "40px 40px",
              }}
            >
              <MiniMap
                className="!bg-surface-2 !border-0 absolute bottom-4 right-4"
                nodeColor={(n) =>
                  (n.data as ArchNodeData)?.color ?? "var(--muted)"
                }
                maskColor="rgba(10,12,24,0.7)"
              />
            </ReactFlow>
          </ReactFlowProvider>

          {/* Layer legend (top-left) */}
          <div className="absolute top-4 left-4 rounded-lg bg-surface/90 backdrop-blur border border-border p-3 pointer-events-none z-10">
            {layerLegend.map((l) => (
              <div key={l.label} className="flex items-center gap-2 py-0.5">
                <span
                  className="size-2.5 rounded-full shrink-0"
                  style={{ background: l.color }}
                />
                <span className="text-[11px] text-foreground/70 w-16">
                  {l.label}
                </span>
                <span className="text-[11px] text-muted">({l.count})</span>
              </div>
            ))}
          </div>

          {/* ── AI Assistant (bottom-left) ── */}
          {showAssistant && (
            <div className="absolute bottom-4 left-4 w-80 rounded-xl border border-border bg-surface/95 backdrop-blur overflow-hidden z-10">
              <div className="flex items-center justify-between px-3 py-2.5 border-b border-border">
                <div className="flex items-center gap-2">
                  <div className="size-6 rounded-full bg-teal/20 flex items-center justify-center">
                    <MessageSquare className="size-3 text-teal" />
                  </div>
                  <span className="text-xs font-semibold text-foreground">
                    Claude
                  </span>
                  <span className="text-[10px] text-muted">
                    · 21 tools
                  </span>
                </div>
                <button
                  onClick={() => setShowAssistant(false)}
                  className="text-muted hover:text-foreground"
                >
                  <X className="size-3.5" />
                </button>
              </div>

              <div className="max-h-48 overflow-y-auto p-3 space-y-3">
                {assistantMessages.map((msg, i) => (
                  <div
                    key={i}
                    className={`rounded-lg p-2.5 text-[11px] leading-relaxed ${
                      msg.role === "user"
                        ? "ml-8 bg-teal/10 text-teal"
                        : "bg-surface-2 text-foreground/80"
                    }`}
                  >
                    {msg.text}
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-2 p-2.5 border-t border-border">
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask Claude…"
                  className="flex-1 bg-transparent text-xs text-foreground placeholder:text-muted outline-none"
                />
                <button
                  className="rounded-md bg-teal/20 p-1.5 text-teal hover:bg-teal/30 transition-colors"
                >
                  <Send className="size-3.5" />
                </button>
              </div>
            </div>
          )}

          {!showAssistant && (
            <button
              onClick={() => setShowAssistant(true)}
              className="absolute bottom-4 left-4 rounded-lg bg-surface border border-border p-2.5 text-muted hover:text-teal transition-colors z-10"
              title="Open AI assistant"
            >
              <MessageSquare className="size-4" />
            </button>
          )}
        </div>

        {/* ── Right: Component Properties ── */}
        {selectedNode && selectedData ? (
          <div className="w-72 shrink-0 border-l border-border bg-surface overflow-y-auto">
            <div className="flex items-center justify-between px-4 py-3 border-b border-border sticky top-0 bg-surface">
              <h2 className="text-sm font-semibold text-foreground">
                Component Properties
              </h2>
              <button
                onClick={() => setSelectedNode(null)}
                className="text-muted hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="p-4 space-y-4">
              {/* Name */}
              <div>
                <label className="text-[10px] text-muted block mb-1">Name</label>
                <input
                  value={selectedData.label}
                  onChange={(e) =>
                    setNodes((nds) =>
                      nds.map((n) =>
                        n.id === selectedNode.id
                          ? { ...n, data: { ...n.data, label: e.target.value } }
                          : n
                      )
                    )
                  }
                  className="w-full rounded-md bg-background border border-border px-3 py-2 text-xs text-foreground outline-none focus:border-teal/40 transition-colors"
                />
              </div>

              {/* Type */}
              <div>
                <label className="text-[10px] text-muted block mb-1">Type</label>
                <select
                  value={selectedData.type}
                  onChange={(e) =>
                    setNodes((nds) =>
                      nds.map((n) =>
                        n.id === selectedNode.id
                          ? {
                              ...n,
                              data: {
                                ...n.data,
                                type: e.target.value,
                              },
                            }
                          : n
                      )
                    )
                  }
                  className="w-full rounded-md bg-background border border-border px-3 py-2 text-xs text-foreground outline-none focus:border-teal/40"
                >
                  <option value="Plane">Plane</option>
                  <option value="Database">Database</option>
                  <option value="Service">Service</option>
                  <option value="Agent Runtime">Agent Runtime</option>
                  <option value="Governance">Governance</option>
                  <option value="Integration">Integration</option>
                  <option value="Actor">Actor</option>
                </select>
              </div>

              {/* Layer */}
              <div>
                <label className="text-[10px] text-muted block mb-1">Layer</label>
                <select
                  value={selectedData.layer}
                  onChange={(e) =>
                    setNodes((nds) =>
                      nds.map((n) =>
                        n.id === selectedNode.id
                          ? {
                              ...n,
                              data: {
                                ...n.data,
                                layer: e.target.value,
                              },
                            }
                          : n
                      )
                    )
                  }
                  className="w-full rounded-md bg-background border border-border px-3 py-2 text-xs text-foreground outline-none focus:border-teal/40"
                >
                  {["cloud", "edge", "data", "intelligence", "governance", "user"].map(
                    (l) => (
                      <option key={l} value={l}>
                        {l}
                      </option>
                    )
                  )}
                </select>
              </div>

              {/* Tech */}
              {selectedData.tech && (
                <div>
                  <label className="text-[10px] text-muted block mb-1">
                    Tech
                  </label>
                  <p className="rounded-md bg-background border border-border px-3 py-2 text-xs text-foreground/70 font-mono">
                    {selectedData.tech}
                  </p>
                </div>
              )}

              {/* Description */}
              {selectedData.description && (
                <div>
                  <label className="text-[10px] text-muted block mb-1">
                    Description
                  </label>
                  <p className="rounded-md bg-background border border-border px-3 py-2 text-xs text-foreground/70">
                    {selectedData.description}
                  </p>
                </div>
              )}

              {/* Constraints */}
              {selectedData.constraints && (
                <div>
                  <label className="text-[10px] text-muted block mb-1">
                    Constraints
                  </label>
                  <p className="rounded-md bg-background border border-amber/20 px-3 py-2 text-xs text-amber/80">
                    {selectedData.constraints}
                  </p>
                </div>
              )}

              {/* Visual Properties (collapsible hint) */}
              <div>
                <button className="flex items-center gap-1 text-[10px] text-muted hover:text-foreground transition-colors">
                  <Layers className="size-3" />
                  <span>Visual Properties</span>
                </button>
              </div>

              {/* Delete */}
              <button
                onClick={() => {
                  setNodes((nds) => nds.filter((n) => n.id !== selectedNode.id));
                  setEdges((eds) =>
                    eds.filter(
                      (e) =>
                        e.source !== selectedNode.id &&
                        e.target !== selectedNode.id
                    )
                  );
                  setSelectedNode(null);
                }}
                className="w-full rounded-md bg-rose/10 border border-rose/20 text-rose text-xs py-2.5 hover:bg-rose/20 transition-colors flex items-center justify-center gap-2"
              >
                <Trash className="size-3.5" />
                Delete Component
              </button>
            </div>
          </div>
        ) : (
          <div className="w-72 shrink-0 border-l border-border bg-surface hidden lg:flex flex-col items-center justify-center p-6">
            <div className="size-12 rounded-xl bg-surface-2 border border-border flex items-center justify-center mb-3">
              <Box className="size-5 text-muted/40" />
            </div>
            <p className="text-xs text-muted text-center leading-relaxed">
              Select a component on the canvas
              <br />
              to edit its properties
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
