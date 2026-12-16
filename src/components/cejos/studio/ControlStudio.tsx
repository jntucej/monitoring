"use client";
import React, { useState, useEffect, useRef, useContext, createContext, useMemo } from 'react';
import {
  Box,
  Cpu,
  Network,
  GitBranch,
  Clock,
  Layers,
  Plus,
  Link2,
  Maximize2,
  Tag,
  Activity,
  Sparkles,
  Terminal,
  Search,
  Trash2,
  Play,
  Pause,
  RotateCcw,
  Shuffle,
  Eye,
  Shield,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Check,
  X,
  Send,
  Sliders,
  Zap,
  Database,
  Server,
  Lock,
  ArrowRight,
  ChevronRight,
  ChevronDown,
  Folder,
  FileCode,
  Radio,
  Compass,
  RefreshCw,
} from 'lucide-react';

// ============================================================================
// 1. GLOBAL AUTONOMOUS CATALOG CONTEXT (2026 -> 2050 ZERO-HARDCODED STATE)
// ============================================================================

const INITIAL_POLICIES = [
  {
    id: 'pol-jjr23',
    code: 'JJR23',
    name: 'JJR23 Autonomous Regulations',
    effectiveFrom: 2023,
    effectiveTo: 2026,
    eligiblePct: 75,
    condonationPct: 65,
    condonationFeeInr: 1000,
    girlsCurfew: '21:00',
    boysCurfew: '22:00',
    status: 'ACTIVE',
  },
  {
    id: 'pol-jjr27',
    code: 'JJR27',
    name: 'JJR27 Next-Gen Autonomous',
    effectiveFrom: 2027,
    effectiveTo: 2031,
    eligiblePct: 75,
    condonationPct: 65,
    condonationFeeInr: 1500,
    girlsCurfew: '21:30',
    boysCurfew: '22:30',
    status: 'ACTIVE',
  },
  {
    id: 'pol-r32',
    code: 'R32-NEP',
    name: 'R32 NEP-2020 ABC Flexible Track',
    effectiveFrom: 2032,
    effectiveTo: 2050,
    eligiblePct: 70,
    condonationPct: 60,
    condonationFeeInr: 2000,
    girlsCurfew: '22:00',
    boysCurfew: '22:00',
    status: 'ACTIVE',
  },
];

const INITIAL_PIPELINES = [
  {
    id: 'run-1452',
    num: '#1452',
    title: 'JJR23 Attendance Gate (75% / 65%)',
    hash: '6bav54 · 300',
    ago: '12 mins ago',
    status: 'SUCCESSFUL',
    total: 350,
    passed: 350,
    failed: 0,
    regulation: 'JJR23',
  },
  {
    id: 'run-1451',
    num: '#1451',
    title: 'JJR27 Credit & NEP Rollover Lint',
    hash: '6bav58 · 320',
    ago: '38 mins ago',
    status: 'SUCCESSFUL',
    total: 350,
    passed: 350,
    failed: 0,
    regulation: 'JJR27',
  },
  {
    id: 'run-1450',
    num: '#1450',
    title: 'Curfew 21:00 Watch & H0201 Debounce',
    hash: '4c9e12 · 288',
    ago: '2 hours ago',
    status: 'SUCCESSFUL',
    total: 350,
    passed: 350,
    failed: 0,
    regulation: 'JJR23',
  },
  {
    id: 'run-1449',
    num: '#1449',
    title: 'R32-NEP Multi-Entry Credit Matrix',
    hash: '9f1a08 · 241',
    ago: '1 day ago',
    status: 'SUCCESSFUL',
    total: 350,
    passed: 350,
    failed: 0,
    regulation: 'R32-NEP',
  },
];

const CatalogContext = createContext<any>(null);

function CatalogProvider({ children }: { children: React.ReactNode }) {
  const [selectedYear, setSelectedYear] = useState(2026);
  const [catalogVersion, setCatalogVersion] = useState(4);
  const [policies, setPolicies] = useState(INITIAL_POLICIES);
  const [pipelineRuns, setPipelineRuns] = useState(INITIAL_PIPELINES);
  const [outboxLogs, setOutboxLogs] = useState([
    { id: 'ob-1', time: '19:24:10', type: 'CATALOG_SYNC', detail: 'Redis /api/config/catalog hydrated (JNTUHCEJ)' },
    { id: 'ob-2', time: '19:25:02', type: 'H0201_PULSE', detail: 'Gate Monitor heartbeat 12ms · 300s debounce OK' },
    { id: 'ob-3', time: '19:26:41', type: 'OUTBOX_RELAY', detail: 'FOR UPDATE SKIP LOCKED drained 14 events (0 DLQ)' },
  ]);

  const activePolicy = useMemo(() => {
    const exact = policies.find((p) => selectedYear >= p.effectiveFrom && selectedYear <= p.effectiveTo);
    return exact || policies[policies.length - 1];
  }, [policies, selectedYear]);

  const pushLog = (type: string, detail: string) => {
    const time = new Date().toTimeString().slice(0, 8);
    setOutboxLogs((prev) => [{ id: `ob-${Date.now()}`, time, type, detail }, ...prev.slice(0, 19)]);
  };

  const publishPolicy = (newPol: any) => {
    setPolicies((prev) => [newPol, ...prev]);
    setCatalogVersion((v) => v + 1);
    setSelectedYear(newPol.effectiveFrom);
    pushLog('POLICY_PUBLISHED', `${newPol.code} [${newPol.effectiveFrom}–${newPol.effectiveTo}] committed via Quorum`);
    setPipelineRuns((prev) => [
      {
        id: `run-${Date.now()}`,
        num: `#${1453 + prev.length}`,
        title: `${newPol.code} Gate (${newPol.eligiblePct}% / ${newPol.condonationPct}%) · ₹${newPol.condonationFeeInr}`,
        hash: `quorum · ${newPol.effectiveFrom}`,
        ago: 'Just now',
        status: 'SUCCESSFUL',
        total: 350,
        passed: 350,
        failed: 0,
        regulation: newPol.code,
      },
      ...prev,
    ]);
  };

  return (
    <CatalogContext.Provider
      value={{
        selectedYear,
        setSelectedYear,
        catalogVersion,
        setCatalogVersion,
        policies,
        activePolicy,
        publishPolicy,
        pipelineRuns,
        outboxLogs,
        pushLog,
      }}
    >
      {children}
    </CatalogContext.Provider>
  );
}

const useCatalog = () => useContext(CatalogContext);

// ============================================================================
// PAGE 1: 3D ARCHITECTURE (ISOMETRIC 3D ARCHITECTURE EDITOR)
// ============================================================================

const INITIAL_ISO_NODES = [
  {
    id: 'pg-rls',
    name: 'PostgreSQL + pgvector (RLS)',
    type: 'data',
    layer: 'data',
    x: 190,
    y: 175,
    shape: 'cylinder',
    tech: 'PostgreSQL 16, pgvector, Row-Level Security, R2 Cold Archive',
    desc: 'Authoritative per-institution relational ledger & versioned RAG embeddings with tombstoned_at recall.',
    constraints: 'Strict tenant_id RLS. Zero public port exposure. 1-yr hot / 8-yr cold R2.',
  },
  {
    id: 'policy-eng',
    name: 'Policy Engine',
    type: 'services',
    layer: 'services',
    x: 370,
    y: 120,
    shape: 'cube',
    tech: 'JSONLogic, Pre-Activation Linter, StepUpModal Quorum',
    desc: 'Deterministic RBAC/ABAC & regulation evaluator. LLM proposes plans; Policy Engine decides.',
    constraints: 'Immutable Meta-Rule: governance_matrix edits require PRINCIPAL + SYSADMIN.',
  },
  {
    id: 'autopilot',
    name: 'AUTOPILOT Kernel',
    type: 'services',
    layer: 'services',
    x: 340,
    y: 255,
    shape: 'cube',
    tech: 'Python FastAPI, 48 Logical Agent Manifests, Redis Workers',
    desc: 'Central orchestration runtime coordinating 8 university agent divisions on a single lightweight engine.',
    constraints: 'Max 1.5 GB RAM on JNTUHCEJ 8 GB Debian Edge. Timeout 30s per step.',
  },
  {
    id: 'outbox',
    name: 'Outbox & Deadline Relay',
    type: 'services',
    layer: 'services',
    x: 340,
    y: 385,
    shape: 'cube',
    tech: 'PostgreSQL FOR UPDATE SKIP LOCKED, 1-Min Ticker, DLQ',
    desc: 'Guarantees atomic state + event delivery, 1-min curfew/SLA silence sweeps, and idempotent retries.',
    constraints: 'processed_events ON CONFLICT DO NOTHING. Max 5 retries before DLQ.',
  },
  {
    id: 'omniroute',
    name: 'OmniRoute + FastAPI Hub',
    type: 'api',
    layer: 'api',
    x: 525,
    y: 235,
    shape: 'cube',
    tech: 'OmniRoute Gateway, FastAPI, Token Metering, Circuit Breaker',
    desc: 'Task-based multi-model router with per-tenant cost accounting and 60s Fast-Lookup circuit breaker.',
    constraints: 'Flips llm_circuit_open = true on 60s timeout -> deterministic KB fallback.',
  },
  {
    id: 'nextjs',
    name: 'Next.js 19-Role Workbenches',
    type: 'control',
    layer: 'control',
    x: 545,
    y: 380,
    shape: 'cube',
    tech: 'React 18, Next.js App Router, Tailwind, HeroUI, json-logic-js',
    desc: 'Zero-hardcoded UI hydrated from /api/config/catalog & form_schemas for all 19 campus roles.',
    constraints: 'Static campus wayfinding by default. Press-for-Details on all locked fields.',
  },
  {
    id: 'h0201',
    name: 'H0201 Gate Edge',
    type: 'control',
    layer: 'control',
    x: 435,
    y: 490,
    shape: 'cube',
    tech: 'H0201 Biometric Terminals, Tailscale Tunnel, 300s Debounce',
    desc: 'Campus edge hardware adapter reconciling gate punches, 30m GPS cutoff, and offline catch-up.',
    constraints: 'Outbound encrypted tunnel only. Monotonic punch_at >= last_gate_at.',
  },
  {
    id: 'users',
    name: 'Campus Users',
    type: 'control',
    layer: 'control',
    x: 695,
    y: 460,
    shape: 'cube',
    tech: 'Principal, HOD, OIE, Faculty, Students, Parents, Wardens',
    desc: 'JNTUHCEJ stakeholders interacting via Web Workbenches and @cej_server_bot 1-Click Telegram.',
    constraints: 'Authenticated session derives tenant_id; never trust browser-supplied tenant.',
  },
];

const INITIAL_ISO_EDGES = [
  { id: 'e1', from: 'pg-rls', to: 'policy-eng', label: 'SQL', color: '#EF4444' },
  { id: 'e2', from: 'pg-rls', to: 'autopilot', label: 'RLS', color: '#EF4444' },
  { id: 'e3', from: 'pg-rls', to: 'outbox', label: 'OUTBOX', color: '#EF4444' },
  { id: 'e4', from: 'policy-eng', to: 'omniroute', label: 'INTERNAL', color: '#10B981' },
  { id: 'e5', from: 'autopilot', to: 'omniroute', label: 'OMNIROUTE', color: '#10B981' },
  { id: 'e6', from: 'outbox', to: 'omniroute', label: 'INTERNAL', color: '#10B981' },
  { id: 'e7', from: 'omniroute', to: 'nextjs', label: 'HTTP', color: '#8B5CF6' },
  { id: 'e8', from: 'h0201', to: 'nextjs', label: 'TAILSCALE', color: '#06B6D4' },
  { id: 'e9', from: 'nextjs', to: 'users', label: 'HTTP', color: '#06B6D4' },
];

const LAYER_COLORS = {
  control: { top: '#38BDF8', left: '#0284C7', right: '#0369A1', glow: '#06B6D4', dot: 'bg-sky-400' },
  api: { top: '#A78BFA', left: '#7C3AED', right: '#5B21B6', glow: '#8B5CF6', dot: 'bg-violet-400' },
  services: { top: '#34D399', left: '#059669', right: '#047857', glow: '#10B981', dot: 'bg-emerald-400' },
  data: { top: '#F87171', left: '#DC2626', right: '#991B1B', glow: '#EF4444', dot: 'bg-rose-400' },
};

function PageArchitecture3D() {
  const { activePolicy, selectedYear, outboxLogs, pushLog, publishPolicy } = useCatalog();
  const [nodes, setNodes] = useState(INITIAL_ISO_NODES);
  const [edges, setEdges] = useState(INITIAL_ISO_EDGES);
  const [selectedId, setSelectedId] = useState('nextjs');
  const [connectMode, setConnectMode] = useState(false);
  const [connectSource, setConnectSource] = useState(null);
  const [showLabels, setShowLabels] = useState(true);
  const [showFlows, setShowFlows] = useState(true);
  const [showHighlights, setShowHighlights] = useState(true);
  const [showLogs, setShowLogs] = useState(false);
  const [search, setSearch] = useState('');
  const [zoom, setZoom] = useState(1);

  // Copilot Chat state
  const [chatInput, setChatInput] = useState('');
  const [copilotOpen, setCopilotOpen] = useState(true);
  useEffect(() => {
    // On phones the floating widget would cover most of the canvas,
    // so start it collapsed there; the user can expand it from the header.
    if (window.matchMedia('(max-width: 639px)').matches) setCopilotOpen(false);
  }, []);
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: `Hello! I'm AUTOPILOT Copilot (21 tools active). Currently tracking ${activePolicy.code} (${selectedYear}) across ${INITIAL_ISO_NODES.length} isometric components.`,
    },
  ]);

  const selectedNode = nodes.find((n) => n.id === selectedId) || nodes[0];

  const layerCounts = useMemo(() => {
    const counts: Record<string, number> = { control: 0, api: 0, services: 0, data: 0 };
    nodes.forEach((n) => {
      const layer = n.layer as string;
      if (counts[layer] !== undefined) counts[layer]++;
    });
    return counts;
  }, [nodes]);

  const handleAddComponent = () => {
    const id = `node-${Date.now()}`;
    const newNode = {
      id,
      name: `Edge Worker #${nodes.length + 1}`,
      type: 'services',
      layer: 'services',
      x: 240 + ((nodes.length * 67) % 420),
      y: 130 + ((nodes.length * 53) % 320),
      shape: 'cube',
      tech: 'FastAPI Worker, Redis Queue, Tailscale',
      desc: 'Autonomous edge worker dynamically provisioned via Control Plane.',
      constraints: 'Bounded to tenant_id RLS and 256MB memory cap.',
    };
    setNodes((prev) => [...prev, newNode]);
    setSelectedId(id);
    pushLog('TOPOLOGY_ADD', `Added 3D component "${newNode.name}" to Architecture Canvas`);
  };

  const handleNodeClick = (node: any) => {
    if (connectMode) {
      if (!connectSource) {
        setConnectSource(node.id);
      } else if (connectSource !== node.id) {
        setEdges((prev) => [
          ...prev,
          { id: `e-${Date.now()}`, from: connectSource, to: node.id, label: 'INTERNAL', color: '#06B6D4' },
        ]);
        pushLog('TOPOLOGY_LINK', `Connected ${connectSource} -> ${node.id}`);
        setConnectSource(null);
        setConnectMode(false);
      }
    } else {
      setSelectedId(node.id);
    }
  };

  const updateSelected = (field: string, value: any) => {
    setNodes((prev) => prev.map((n) => (n.id === selectedId ? { ...n, [field]: value } : n)));
  };

  const handleDeleteSelected = () => {
    if (nodes.length <= 1) return;
    setNodes((prev) => prev.filter((n) => n.id !== selectedId));
    setEdges((prev) => prev.filter((e) => e.from !== selectedId && e.to !== selectedId));
    setSelectedId(nodes.find((n) => n.id !== selectedId)?.id || '');
    pushLog('TOPOLOGY_REMOVE', `Removed component ${selectedNode?.name}`);
  };

  const runCopilotCommand = (text: string) => {
    const cmd = text.trim();
    if (!cmd) return;
    setMessages((prev) => [...prev, { role: 'user', text: cmd }]);
    setChatInput('');

    setTimeout(() => {
      const lower = cmd.toLowerCase();
      if (lower.includes('2035') || lower.includes('clone')) {
        publishPolicy({
          id: `pol-jjr35-${Date.now()}`,
          code: 'JJR35',
          name: 'JJR35 Autonomous AI-Native Track',
          effectiveFrom: 2035,
          effectiveTo: 2039,
          eligiblePct: 72,
          condonationPct: 62,
          condonationFeeInr: 2200,
          girlsCurfew: '22:00',
          boysCurfew: '22:30',
          status: 'ACTIVE',
        });
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: 'Cloned & published JJR35 (2035–2039, 72% Safe / 62% Condonation) via Quorum! Global Time-Travel Slider updated to 2035.',
          },
        ]);
      } else if (lower.includes('h0201') || lower.includes('pulse')) {
        setSelectedId('h0201');
        pushLog('H0201_SIM', 'Simulated 300s biometric debounce pulse on Main Gate H0201 -> DUPLICATE_IGNORED');
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: 'Simulated H0201 Gate Edge pulse: 300s debounce active, monotonic punch_at >= last_gate_at verified. Logged to Outbox.',
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: `Architecture verified: ${nodes.length} active nodes, ${edges.length} encrypted links. Active regulation: ${activePolicy.code} (≥${activePolicy.eligiblePct}% Safe). Zero cross-tenant RLS violations.`,
          },
        ]);
      }
    }, 250);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-76px)] bg-[#07090F] overflow-hidden">
      {/* Top Editor Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 bg-[#0C101B] border-b border-white/10 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={handleAddComponent}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161D2F] hover:bg-indigo-600/30 border border-white/10 text-slate-200 transition"
          >
            <Plus className="w-3.5 h-3.5 text-cyan-400" /> Add Component
          </button>
          <button
            onClick={() => {
              setConnectMode((v) => !v);
              setConnectSource(null);
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition ${
              connectMode
                ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                : 'bg-[#161D2F] border-white/10 text-slate-300 hover:text-white'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" /> {connectMode ? (connectSource ? 'Select Target...' : 'Select Source...') : 'Add Connection'}
          </button>
          <button
            onClick={() => setZoom(1)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161D2F] hover:bg-white/10 border border-white/10 text-slate-300"
          >
            <Maximize2 className="w-3.5 h-3.5" /> Zoom to Fit
          </button>
          <div className="h-4 w-px bg-white/10 mx-1 hidden sm:block" />
          <button
            onClick={() => setShowLabels((v) => !v)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border ${
              showLabels ? 'bg-sky-500/20 border-sky-400/50 text-sky-300' : 'bg-[#161D2F] border-white/10 text-slate-400'
            }`}
          >
            <Tag className="w-3.5 h-3.5" /> Labels
          </button>
          <button
            onClick={() => setShowFlows((v) => !v)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border ${
              showFlows ? 'bg-violet-500/20 border-violet-400/50 text-violet-300' : 'bg-[#161D2F] border-white/10 text-slate-400'
            }`}
          >
            <Activity className="w-3.5 h-3.5" /> Flows
          </button>
          <button
            onClick={() => setShowHighlights((v) => !v)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border ${
              showHighlights ? 'bg-rose-500/20 border-rose-400/50 text-rose-300' : 'bg-[#161D2F] border-white/10 text-slate-400'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" /> Highlights
          </button>
          <button
            onClick={() => setShowLogs((v) => !v)}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border ${
              showLogs ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300' : 'bg-[#161D2F] border-white/10 text-slate-300'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" /> Outbox Logs
            <span className="px-1.5 py-0.2 rounded-full bg-indigo-500/30 text-indigo-200 font-mono text-[10px]">
              {outboxLogs.length}
            </span>
          </button>
        </div>

        <div className="relative w-48 sm:w-56">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search nodes... (⌘K)"
            className="w-full bg-[#111726] border border-white/10 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
          />
        </div>
      </div>

      {/* Main Split Area: Isometric Canvas + Right Inspector */}
      <div className="flex-1 flex flex-col lg:flex-row min-h-0 relative overflow-hidden">
        {/* Isometric 3D Canvas */}
        <div className="flex-1 relative bg-[#07090F] overflow-hidden select-none min-h-[420px]">
          <svg
            viewBox="0 0 880 580"
            className="w-full h-full"
            style={{ transform: `scale(${zoom})`, transition: 'transform 0.2s ease' }}
          >
            <defs>
              {/* Isometric Grid Pattern */}
              <pattern id="isoGrid" width="60" height="34.64" patternUnits="userSpaceOnUse">
                <path
                  d="M 30 0 L 60 17.32 L 30 34.64 L 0 17.32 Z"
                  fill="none"
                  stroke="rgba(99, 102, 241, 0.14)"
                  strokeWidth="0.8"
                />
              </pattern>
              <filter id="neonGlow" x="-40%" y="-40%" width="180%" height="180%">
                <feGaussianBlur stdDeviation="4" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            <rect width="880" height="580" fill="url(#isoGrid)" />

            {/* Edges with Animated Glowing Flow Packets */}
            {edges.map((edge) => {
              const src = nodes.find((n) => n.id === edge.from);
              const dst = nodes.find((n) => n.id === edge.to);
              if (!src || !dst) return null;
              const isRelated = selectedId === src.id || selectedId === dst.id;
              const mx = (src.x + dst.x) / 2;
              const my = (src.y + dst.y) / 2;
              const pathD = `M ${src.x} ${src.y} L ${dst.x} ${dst.y}`;

              return (
                <g key={edge.id}>
                  <path
                    d={pathD}
                    stroke={isRelated && showHighlights ? edge.color : 'rgba(148,163,184,0.35)'}
                    strokeWidth={isRelated && showHighlights ? 2.5 : 1.5}
                    strokeDasharray={showFlows ? '8 6' : 'none'}
                    fill="none"
                  />
                  {showFlows && (
                    <circle r="3.5" fill={edge.color} filter="url(#neonGlow)">
                      <animateMotion dur="2.6s" repeatCount="indefinite" path={pathD} />
                    </circle>
                  )}
                  {showLabels && (
                    <g transform={`translate(${mx}, ${my - 8})`}>
                      <rect x="-26" y="-8" width="52" height="15" rx="4" fill="#0C101B" stroke="rgba(255,255,255,0.12)" />
                      <text textAnchor="middle" y="3" fill="#CBD5E1" fontSize="8" fontFamily="monospace">
                        {edge.label}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}

            {/* 3D Isometric Nodes */}
            {nodes.map((node) => {
              const c = (LAYER_COLORS as Record<string, typeof LAYER_COLORS.control>)[node.layer] || LAYER_COLORS.services;
              const isSelected = node.id === selectedId;
              const matchesSearch = !search || node.name.toLowerCase().includes(search.toLowerCase());
              const opacity = matchesSearch ? 1 : 0.25;

              return (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  onClick={() => handleNodeClick(node)}
                  className="cursor-pointer"
                  opacity={opacity}
                >
                  {/* Glowing Base Ring */}
                  <ellipse
                    cx="0"
                    cy="18"
                    rx="36"
                    ry="19"
                    fill={isSelected ? `${c.glow}33` : 'rgba(15,23,42,0.75)'}
                    stroke={isSelected ? c.glow : `${c.glow}88`}
                    strokeWidth={isSelected ? 2.5 : 1.2}
                    filter={isSelected && showHighlights ? 'url(#neonGlow)' : undefined}
                  />

                  {node.shape === 'cylinder' ? (
                    <g>
                      <path d="M -22 -14 L -22 10 A 22 11 0 0 0 22 10 L 22 -14 Z" fill={c.left} />
                      <ellipse cx="0" cy="-14" rx="22" ry="11" fill={c.top} />
                      <path d="M -22 -5 A 22 11 0 0 0 22 -5" fill="none" stroke="rgba(0,0,0,0.28)" strokeWidth="2" />
                      <path d="M -22 3 A 22 11 0 0 0 22 3" fill="none" stroke="rgba(0,0,0,0.28)" strokeWidth="2" />
                    </g>
                  ) : (
                    <g>
                      {/* Isometric 3D Extruded Block */}
                      <polygon points="0,-24 26,-11 0,2 -26,-11" fill={c.top} />
                      <polygon points="-26,-11 0,2 0,18 -26,5" fill={c.left} />
                      <polygon points="26,-11 0,2 0,18 26,5" fill={c.right} />
                    </g>
                  )}

                  {showLabels && (
                    <text
                      y="-32"
                      textAnchor="middle"
                      fill="#F8FAFC"
                      fontSize="10.5"
                      fontWeight="600"
                      style={{ textShadow: '0 2px 6px rgba(0,0,0,0.9)' }}
                    >
                      {node.name}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Top-Left Floating Layer Legend */}
          <div className="absolute top-3 left-3 bg-[#0C101B]/90 backdrop-blur-md border border-white/10 rounded-xl p-3 text-xs space-y-1.5 w-44 shadow-xl">
            {[
              { key: 'control', label: 'control', dot: 'bg-sky-400' },
              { key: 'api', label: 'api', dot: 'bg-violet-400' },
              { key: 'services', label: 'services', dot: 'bg-emerald-400' },
              { key: 'data', label: 'data', dot: 'bg-rose-400' },
            ].map((l) => (
              <div key={l.key} className="flex items-center justify-between text-slate-300">
                <span className="flex items-center gap-2">
                  <span className={`w-2 h-2 rounded-full ${l.dot}`} />
                  {l.label}
                </span>
                <span className="font-mono text-slate-400">({layerCounts[l.key]})</span>
              </div>
            ))}
          </div>

          {/* Outbox Logs Floating Drawer */}
          {showLogs && (
            <div className="absolute top-3 right-3 w-80 bg-[#0C101B]/95 backdrop-blur-md border border-white/15 rounded-xl p-3 shadow-2xl z-20">
              <div className="flex items-center justify-between pb-2 border-b border-white/10 text-xs">
                <span className="font-mono font-semibold text-emerald-400">domain_outbox Live Stream</span>
                <button onClick={() => setShowLogs(false)} className="text-slate-400 hover:text-white">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="mt-2 space-y-1.5 max-h-48 overflow-y-auto text-[11px] font-mono">
                {outboxLogs.map((l: any) => (
                  <div key={l.id} className="p-2 rounded bg-[#111726] border border-white/5">
                    <div className="flex justify-between text-cyan-400">
                      <span>{l.type}</span>
                      <span className="text-slate-500">{l.time}</span>
                    </div>
                    <div className="text-slate-300 mt-0.5 font-sans">{l.detail}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Bottom-Left Floating AUTOPILOT Copilot Chat Widget */}
          <div className="absolute bottom-3 left-3 w-80 sm:w-96 bg-[#0C101B]/92 backdrop-blur-xl border border-white/15 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-72">
            <div className="px-3.5 py-2.5 bg-[#111726] border-b border-white/10 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 font-semibold text-white">
                <Sparkles className="w-3.5 h-3.5 text-violet-400" />
                AUTOPILOT Copilot
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                  21 tools · Active
                </span>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-[10px] text-slate-400">{activePolicy.code}</span>
                <button
                  onClick={() => setCopilotOpen((v) => !v)}
                  aria-label={copilotOpen ? 'Collapse copilot' : 'Expand copilot'}
                  className="p-0.5 rounded text-slate-400 hover:text-white transition"
                >
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${copilotOpen ? '' : 'rotate-180'}`}
                  />
                </button>
              </div>
            </div>

            {copilotOpen && (
              <>
                <div className="p-3 space-y-2 overflow-y-auto flex-1 text-xs">
              {messages.map((m, i) => (
                <div
                  key={i}
                  className={`p-2.5 rounded-xl leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-indigo-600/30 border border-indigo-400/30 text-indigo-100 ml-8'
                      : 'bg-[#141B2D] border border-white/5 text-slate-200 mr-4'
                  }`}
                >
                  {m.text}
                </div>
              ))}
            </div>

            <div className="px-2.5 pb-1.5 flex flex-wrap gap-1">
              {['Inspect architecture', 'Clone rule for 2035', 'Simulate H0201 pulse'].map((q) => (
                <button
                  key={q}
                  onClick={() => runCopilotCommand(q)}
                  className="text-[10px] px-2 py-1 rounded-md bg-white/5 hover:bg-indigo-500/25 border border-white/10 text-slate-300 transition"
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runCopilotCommand(chatInput);
              }}
              className="p-2 border-t border-white/10 flex gap-1.5"
            >
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Ask AUTOPILOT..."
                className="flex-1 bg-[#111726] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
              />
              <button
                type="submit"
                className="p-1.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-white"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
              </>
            )}
          </div>
        </div>

        {/* Right-Hand Component Properties Inspector */}
        <div className="w-full lg:w-80 bg-[#0C101B] border-t lg:border-t-0 lg:border-l border-white/10 p-4 flex flex-col justify-between overflow-y-auto">
          {selectedNode ? (
            <div className="space-y-3.5 text-xs">
              <div className="flex items-center justify-between pb-2.5 border-b border-white/10">
                <h3 className="text-sm font-bold text-white">Component Properties</h3>
                <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white/5 text-cyan-300">
                  {selectedNode.id}
                </span>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Name</label>
                <input
                  value={selectedNode.name}
                  onChange={(e) => updateSelected('name', e.target.value)}
                  className="w-full bg-[#111726] border border-white/10 rounded-lg px-2.5 py-1.5 text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-slate-400 mb-1">Type</label>
                  <select
                    value={selectedNode.type}
                    onChange={(e) => updateSelected('type', e.target.value)}
                    className="w-full bg-[#111726] border border-white/10 rounded-lg px-2 py-1.5 text-white"
                  >
                    <option value="control">control</option>
                    <option value="api">api</option>
                    <option value="services">services</option>
                    <option value="data">data</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Layer</label>
                  <select
                    value={selectedNode.layer}
                    onChange={(e) => updateSelected('layer', e.target.value)}
                    className="w-full bg-[#111726] border border-white/10 rounded-lg px-2 py-1.5 text-white"
                  >
                    <option value="control">control</option>
                    <option value="api">api</option>
                    <option value="services">services</option>
                    <option value="data">data</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Tech Stack</label>
                <input
                  value={selectedNode.tech}
                  onChange={(e) => updateSelected('tech', e.target.value)}
                  className="w-full bg-[#111726] border border-white/10 rounded-lg px-2.5 py-1.5 text-slate-200 font-mono text-[11px]"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={selectedNode.desc}
                  onChange={(e) => updateSelected('desc', e.target.value)}
                  className="w-full bg-[#111726] border border-white/10 rounded-lg px-2.5 py-1.5 text-slate-200 leading-relaxed"
                />
              </div>

              <div>
                <label className="block text-slate-400 mb-1">Governance Constraints</label>
                <textarea
                  rows={2}
                  value={selectedNode.constraints}
                  onChange={(e) => updateSelected('constraints', e.target.value)}
                  className="w-full bg-[#111726] border border-white/10 rounded-lg px-2.5 py-1.5 text-amber-200/90 font-mono text-[11px]"
                />
              </div>
            </div>
          ) : null}

          <button
            onClick={handleDeleteSelected}
            className="mt-5 w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-semibold transition"
          >
            <Trash2 className="w-3.5 h-3.5" /> Delete Component
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// PAGE 2: NEURAL MESH 3D (INTERACTIVE ROTATABLE 3D NODE NETWORK)
// ============================================================================

const PLANE_LABELS = ['Control Plane', 'Policy Plane', '48-Agent Plane', 'Campus Edge Plane'];

interface MeshNode {
  id: string;
  label: string;
  plane: string;
  x: number;
  y: number;
  z: number;
  latency: number;
  load: number;
}

function createInitialMeshNodes(): MeshNode[] {
  const nodes: MeshNode[] = [];
  const yLevels = [-150, -50, 50, 150];
  let idx = 1;
  yLevels.forEach((y, pIdx) => {
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2 + pIdx * 0.5;
      const radius = 120 + (i % 2) * 55;
      nodes.push({
        id: `mesh-${idx}`,
        label: `${PLANE_LABELS[pIdx].split(' ')[0]}-${idx}`,
        plane: PLANE_LABELS[pIdx],
        x: Math.cos(angle) * radius,
        y,
        z: Math.sin(angle) * radius,
        latency: 8 + ((idx * 7) % 24),
        load: 18 + ((idx * 13) % 68),
      });
      idx++;
    }
  });
  return nodes;
}

function PageNeuralMesh3D() {
  const { activePolicy, selectedYear } = useCatalog();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [nodes, setNodes] = useState(createInitialMeshNodes);
  const [selectedNodeId, setSelectedNodeId] = useState('mesh-1');
  const [autoConnect, setAutoConnect] = useState(true);
  const [showConnections, setShowConnections] = useState(true);
  const [showFlow, setShowFlow] = useState(true);
  const [cameraTour, setCameraTour] = useState(true);

  const camRef = useRef({ yaw: 0.65, pitch: 0.32, zoom: 1.05 });
  const dragRef = useRef({ active: false, lastX: 0, lastY: 0 });
  const projectedRef = useRef<(MeshNode & { sx: number; sy: number; scale: number; depth: number })[]>([]);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId) || nodes[0];

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let animId = 0;
    let tick = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      canvas.width = parent.clientWidth;
      canvas.height = parent.clientHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const project = (x: number, y: number, z: number, w: number, h: number) => {
      const { yaw, pitch, zoom } = camRef.current;
      const cosY = Math.cos(yaw),
        sinY = Math.sin(yaw);
      const x1 = x * cosY - z * sinY;
      const z1 = x * sinY + z * cosY;

      const cosP = Math.cos(pitch),
        sinP = Math.sin(pitch);
      const y2 = y * cosP - z1 * sinP;
      const z2 = y * sinP + z1 * cosP;

      const fov = 680 * zoom;
      const scale = fov / (fov + z2 + 340);
      return { sx: w / 2 + x1 * scale, sy: h / 2 + y2 * scale, scale, depth: z2 };
    };

    const render = () => {
      tick += 0.012;
      if (cameraTour && !dragRef.current.active) {
        camRef.current.yaw += 0.0035;
      }

      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#05070C';
      ctx.fillRect(0, 0, w, h);

      // Draw Floor Spatial Grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.lineWidth = 1;
      for (let g = -240; g <= 240; g += 40) {
        const p1 = project(g, 195, -240, w, h);
        const p2 = project(g, 195, 240, w, h);
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.stroke();

        const p3 = project(-240, 195, g, w, h);
        const p4 = project(240, 195, g, w, h);
        ctx.beginPath();
        ctx.moveTo(p3.sx, p3.sy);
        ctx.lineTo(p4.sx, p4.sy);
        ctx.stroke();
      }

      // Draw 4 Translucent Horizontal Architectural Planes
      [-150, -50, 50, 150].forEach((py, idx) => {
        const corners = [
          project(-190, py, -190, w, h),
          project(190, py, -190, w, h),
          project(190, py, 190, w, h),
          project(-190, py, 190, w, h),
        ];
        ctx.beginPath();
        ctx.moveTo(corners[0].sx, corners[0].sy);
        corners.slice(1).forEach((c) => ctx.lineTo(c.sx, c.sy));
        ctx.closePath();
        ctx.fillStyle = idx === 0 ? 'rgba(16, 185, 129, 0.04)' : 'rgba(56, 189, 248, 0.035)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
        ctx.stroke();
      });

      // Project Nodes
      const projNodes = nodes.map((n) => ({ ...n, ...project(n.x, n.y, n.z, w, h) }));
      projectedRef.current = projNodes;

      // Draw Glowing Cubic Bezier Connections
      if (showConnections && autoConnect) {
        for (let i = 0; i < projNodes.length; i++) {
          const a = projNodes[i];
          const targets = [projNodes[(i + 1) % projNodes.length], projNodes[(i + 6) % projNodes.length]];
          targets.forEach((b, tIdx) => {
            const isSel = a.id === selectedNodeId || b.id === selectedNodeId;
            const cpx = (a.sx + b.sx) / 2;
            const cpy = (a.sy + b.sy) / 2 - (tIdx === 0 ? 35 : -35);

            ctx.beginPath();
            ctx.moveTo(a.sx, a.sy);
            ctx.quadraticCurveTo(cpx, cpy, b.sx, b.sy);
            ctx.strokeStyle = isSel ? 'rgba(16, 185, 129, 0.85)' : 'rgba(56, 189, 248, 0.24)';
            ctx.lineWidth = isSel ? 1.8 : 0.9;
            ctx.stroke();

            if (showFlow) {
              const t = (tick * 0.45 + (i * 0.17 + tIdx * 0.5)) % 1;
              const inv = 1 - t;
              const fx = inv * inv * a.sx + 2 * inv * t * cpx + t * t * b.sx;
              const fy = inv * inv * a.sy + 2 * inv * t * cpy + t * t * b.sy;
              ctx.beginPath();
              ctx.arc(fx, fy, isSel ? 3 : 2, 0, Math.PI * 2);
              ctx.fillStyle = isSel ? '#34D399' : '#38BDF8';
              ctx.fill();
            }
          });
        }
      }

      // Depth-sorted Nodes
      [...projNodes]
        .sort((a, b) => b.depth - a.depth)
        .forEach((n) => {
          const isSel = n.id === selectedNodeId;
          const r = Math.max(3, (isSel ? 6.5 : 4.2) * n.scale);
          ctx.beginPath();
          ctx.arc(n.sx, n.sy, r, 0, Math.PI * 2);
          ctx.fillStyle = isSel ? '#10B981' : '#38BDF8';
          ctx.fill();
          if (isSel) {
            ctx.beginPath();
            ctx.arc(n.sx, n.sy, r + 5, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(16, 185, 129, 0.6)';
            ctx.lineWidth = 1.5;
            ctx.stroke();
          }
        });

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [nodes, selectedNodeId, autoConnect, showConnections, showFlow, cameraTour]);

  const handleMouseDown = (e: React.MouseEvent) => {
    dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
  };
  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    camRef.current.yaw += dx * 0.008;
    camRef.current.pitch = Math.max(-1.2, Math.min(1.2, camRef.current.pitch + dy * 0.008));
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
  };
  const handleMouseUp = () => {
    dragRef.current.active = false;
  };
  const handleWheel = (e: React.WheelEvent) => {
    camRef.current.zoom = Math.max(0.55, Math.min(2.2, camRef.current.zoom - e.deltaY * 0.0008));
  };
  const handleCanvasClick = (e: React.MouseEvent) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    let closest: any = null;
    let minD = 22;
    projectedRef.current.forEach((n) => {
      const d = Math.hypot(n.sx - mx, n.sy - my);
      if (d < minD) {
        minD = d;
        closest = n;
      }
    });
    if (closest) setSelectedNodeId(closest.id);
  };

  return (
    <div className="relative h-[calc(100vh-76px)] bg-[#05070C] overflow-hidden">
      <canvas
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
        onClick={handleCanvasClick}
        className="w-full h-full cursor-grab active:cursor-grabbing block"
      />

      {/* Top-Left Floating 3D Node System Guide & Telemetry */}
      <div className="absolute top-4 left-4 w-64 bg-[#0C101B]/85 backdrop-blur-md border border-white/10 rounded-2xl p-4 text-xs space-y-3 shadow-2xl">
        <div className="flex items-center justify-between">
          <span className="font-bold text-white flex items-center gap-1.5">
            <Compass className="w-4 h-4 text-cyan-400" /> 3D Node System
          </span>
          <span className="font-mono text-[10px] text-emerald-400">{nodes.length} nodes</span>
        </div>
        <div className="space-y-1 text-[11px] text-slate-400">
          <div className="text-amber-300 font-semibold">Mouse Controls:</div>
          <div>• Left Drag: Rotate 3D camera</div>
          <div>• Scroll Wheel: Zoom in / out</div>
          <div>• Click Node: Inspect telemetry</div>
        </div>
        {selectedNode && (
          <div className="pt-2.5 border-t border-white/10 space-y-1 font-mono text-[11px]">
            <div className="text-emerald-400 font-bold">{selectedNode.label}</div>
            <div className="text-slate-400">Layer: {selectedNode.plane}</div>
            <div className="text-slate-300">
              Latency: <span className="text-cyan-300">{selectedNode.latency}ms</span> · Load:{' '}
              <span className="text-amber-300">{selectedNode.load}%</span>
            </div>
            <div className="text-indigo-300">Policy: {activePolicy.code} ({selectedYear})</div>
          </div>
        )}
      </div>

      {/* Right Floating Controls Panel */}
      <div className="absolute top-4 right-4 w-56 bg-[#0C101B]/90 backdrop-blur-md border border-white/10 rounded-2xl p-4 text-xs space-y-4 shadow-2xl">
        <div className="font-bold text-white flex items-center gap-2 border-b border-white/10 pb-2">
          <Sliders className="w-3.5 h-3.5 text-cyan-400" /> Controls
        </div>

        <div className="space-y-1.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Network</div>
          <button
            onClick={() => setNodes(createInitialMeshNodes())}
            className="w-full py-1.5 px-3 rounded-lg bg-[#161D2F] hover:bg-white/10 border border-white/10 text-slate-200 flex items-center justify-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Reset Network
          </button>
          <button
            onClick={() =>
              setNodes((prev) => [
                ...prev,
                {
                  id: `mesh-${Date.now()}`,
                  label: `Agent-${prev.length + 1}`,
                  plane: PLANE_LABELS[prev.length % 4],
                  x: (Math.random() - 0.5) * 320,
                  y: [-150, -50, 50, 150][prev.length % 4],
                  z: (Math.random() - 0.5) * 320,
                  latency: 11,
                  load: 34,
                },
              ])
            }
            className="w-full py-1.5 px-3 rounded-lg bg-[#161D2F] hover:bg-white/10 border border-white/10 text-slate-200 flex items-center justify-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> Add Node
          </button>
          <button
            onClick={() =>
              setNodes((prev) =>
                prev.map((n) => ({ ...n, x: (Math.random() - 0.5) * 340, z: (Math.random() - 0.5) * 340 }))
              )
            }
            className="w-full py-1.5 px-3 rounded-lg bg-[#161D2F] hover:bg-white/10 border border-white/10 text-slate-200 flex items-center justify-center gap-1.5"
          >
            <Shuffle className="w-3.5 h-3.5" /> Random Layout
          </button>
        </div>

        <div className="space-y-1.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Display</div>
          {[
            { label: 'Auto Connect', val: autoConnect, set: setAutoConnect },
            { label: 'Connections', val: showConnections, set: setShowConnections },
            { label: 'Flow', val: showFlow, set: setShowFlow },
          ].map((btn) => (
            <button
              key={btn.label}
              onClick={() => btn.set((v) => !v)}
              className={`w-full py-1.5 px-3 rounded-lg font-semibold border transition ${
                btn.val
                  ? 'bg-emerald-600/80 border-emerald-400/50 text-white'
                  : 'bg-[#161D2F] border-white/10 text-slate-400'
              }`}
            >
              {btn.label}: {btn.val ? 'ON' : 'OFF'}
            </button>
          ))}
        </div>

        <div className="space-y-1.5">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">Camera</div>
          <button
            onClick={() => {
              camRef.current = { yaw: 0.65, pitch: 0.32, zoom: 1.05 };
            }}
            className="w-full py-1.5 px-3 rounded-lg bg-[#161D2F] hover:bg-white/10 border border-white/10 text-slate-200"
          >
            Center View
          </button>
          <button
            onClick={() => setCameraTour((v) => !v)}
            className={`w-full py-1.5 px-3 rounded-lg font-semibold border transition ${
              cameraTour
                ? 'bg-cyan-600/80 border-cyan-400/50 text-white'
                : 'bg-[#161D2F] border-white/10 text-slate-400'
            }`}
          >
            Camera Tour: {cameraTour ? 'ON' : 'OFF'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// PAGE 3: AGENT MESH (AGENT-TO-AGENT CONSTELLATION GRAPH)
// ============================================================================

const INITIAL_AGENTS = [
  { id: 'principal', name: 'Principal Exec', div: 'Administration', tier: 'L2 Approval', active: true, x: 310, y: 270 },
  { id: 'attendance', name: 'Attendance Intel', div: 'Academic', tier: 'L3 Autonomous', active: true, x: 240, y: 170 },
  { id: 'exam', name: 'Exam Controller', div: 'Examination', tier: 'L2 Approval', active: true, x: 390, y: 185 },
  { id: 'gate', name: 'Gate Monitor', div: 'Infrastructure', tier: 'L3 Autonomous', active: true, x: 590, y: 350 },
  { id: 'hostel', name: 'Hostel Warden', div: 'Student Services', tier: 'L2 Approval', active: true, x: 650, y: 270 },
  { id: 'helpdesk', name: 'Student Helpdesk', div: 'Student Services', tier: 'L3 Autonomous', active: true, x: 530, y: 420 },
  { id: 'circular', name: 'Circular Recall', div: 'Communication', tier: 'L2 Approval', active: true, x: 470, y: 295 },
  { id: 'naac', name: 'NAAC Reporting', div: 'Intelligence', tier: 'L0 Read', active: true, x: 215, y: 340 },
  { id: 'timetable', name: 'Timetable', div: 'Academic', tier: 'L2 Approval', active: false, x: 150, y: 245 },
  { id: 'finance', name: 'Finance / Fees', div: 'Administration', tier: 'L2 Approval', active: false, x: 350, y: 410 },
  { id: 'omniroute', name: 'OmniRoute Router', div: 'Infrastructure', tier: 'L3 Autonomous', active: true, x: 310, y: 95 },
  { id: 'policy', name: 'Policy Guard', div: 'Administration', tier: 'L3 Autonomous', active: true, x: 430, y: 105 },
  { id: 'curriculum', name: 'Curriculum', div: 'Academic', tier: 'L1 Draft', active: false, x: 185, y: 105 },
  { id: 'faculty', name: 'Faculty Asst', div: 'Research', tier: 'L1 Draft', active: true, x: 695, y: 395 },
  { id: 'grievance', name: 'Grievance', div: 'Examination', tier: 'L2 Approval', active: false, x: 750, y: 315 },
  { id: 'security', name: 'Security Ops', div: 'Infrastructure', tier: 'L2 Approval', active: true, x: 615, y: 455 },
];

const AGENT_LINKS = [
  ['principal', 'attendance'],
  ['principal', 'exam'],
  ['principal', 'naac'],
  ['principal', 'circular'],
  ['principal', 'timetable'],
  ['principal', 'finance'],
  ['attendance', 'omniroute'],
  ['exam', 'policy'],
  ['omniroute', 'policy'],
  ['curriculum', 'attendance'],
  ['circular', 'gate'],
  ['gate', 'hostel'],
  ['gate', 'helpdesk'],
  ['gate', 'faculty'],
  ['gate', 'security'],
  ['hostel', 'grievance'],
];

function PageAgentMesh() {
  const { activePolicy, pushLog } = useCatalog();
  const [agents, setAgents] = useState(INITIAL_AGENTS);
  const [selectedId, setSelectedId] = useState('gate');
  const [mode, setMode] = useState('Agent to Agent');
  const [divFilter, setDivFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [pulsingAgent, setPulsingAgent] = useState<string | null>(null);

  const selectedAgent = agents.find((a) => a.id === selectedId) || agents[0];

  const fireDelegation = () => {
    setPulsingAgent(selectedAgent.id);
    pushLog('AGENT_DELEGATION', `${selectedAgent.name} delegated verified task under ${activePolicy.code}`);
    setTimeout(() => setPulsingAgent(null), 2600);
  };

  return (
    <div className="relative h-[calc(100vh-76px)] bg-gradient-to-br from-[#060913] via-[#09141C] to-[#070B16] overflow-hidden flex flex-col">
      {/* Top Sub-Bar */}
      <div className="px-4 py-2.5 bg-[#0C101B]/80 backdrop-blur border-b border-white/10 flex flex-wrap items-center justify-between gap-2 z-10 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-48">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search agents..."
              className="w-full bg-[#111726] border border-white/10 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white"
            />
          </div>
          <div className="flex bg-[#111726] p-0.5 rounded-lg border border-white/10">
            {['Agent to Agent', 'My Butler', 'Sandbox'].map((m) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition ${
                  mode === m ? 'bg-emerald-500/20 text-emerald-300' : 'text-slate-400 hover:text-white'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        <select
          value={divFilter}
          onChange={(e) => setDivFilter(e.target.value)}
          className="bg-[#111726] border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
        >
          <option value="ALL">All 8 Divisions</option>
          {['Administration', 'Academic', 'Examination', 'Infrastructure', 'Student Services', 'Communication', 'Intelligence', 'Research'].map(
            (d) => (
              <option key={d} value={d}>
                {d}
              </option>
            )
          )}
        </select>
      </div>

      {/* Constellation Graph Canvas */}
      <div className="flex-1 relative overflow-hidden">
        <svg viewBox="0 0 880 520" className="w-full h-full">
          <defs>
            <filter id="emeraldGlow" x="-50%" y="-50%" width="200%" height="200%">
              <feGaussianBlur stdDeviation="5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Links */}
          {AGENT_LINKS.map(([fromId, toId], idx) => {
            const a = agents.find((x) => x.id === fromId);
            const b = agents.find((x) => x.id === toId);
            if (!a || !b) return null;
            const bothActive = a.active && b.active;
            const isPulsing = pulsingAgent === fromId || pulsingAgent === toId;
            const pathD = `M ${a.x} ${a.y} Q ${(a.x + b.x) / 2} ${(a.y + b.y) / 2 - 18} ${b.x} ${b.y}`;
            return (
              <g key={idx}>
                <path
                  d={pathD}
                  fill="none"
                  stroke={isPulsing ? '#34D399' : bothActive ? 'rgba(16,185,129,0.55)' : 'rgba(148,163,184,0.16)'}
                  strokeWidth={isPulsing ? 2.8 : bothActive ? 1.6 : 1}
                  filter={isPulsing ? 'url(#emeraldGlow)' : undefined}
                />
                {(isPulsing || (bothActive && (a.id === selectedId || b.id === selectedId))) && (
                  <circle r="3.5" fill="#34D399" filter="url(#emeraldGlow)">
                    <animateMotion dur="1.4s" repeatCount="indefinite" path={pathD} />
                  </circle>
                )}
              </g>
            );
          })}

          {/* Agent Nodes */}
          {agents.map((a) => {
            const matches =
              (divFilter === 'ALL' || a.div === divFilter) &&
              (!search || a.name.toLowerCase().includes(search.toLowerCase()));
            const isSel = a.id === selectedId;
            return (
              <g
                key={a.id}
                transform={`translate(${a.x}, ${a.y})`}
                onClick={() => setSelectedId(a.id)}
                className="cursor-pointer"
                opacity={matches ? 1 : 0.2}
              >
                {a.active && (
                  <circle
                    r={isSel ? 24 : 19}
                    fill="rgba(16,185,129,0.14)"
                    stroke="#10B981"
                    strokeWidth={isSel ? 2.5 : 1.5}
                    filter="url(#emeraldGlow)"
                  />
                )}
                <circle
                  r={isSel ? 17 : 14}
                  fill={a.active ? '#0F1F1C' : '#111726'}
                  stroke={a.active ? '#34D399' : '#334155'}
                  strokeWidth="1.5"
                />
                <text textAnchor="middle" y="4" fill={a.active ? '#ECFDF5' : '#64748B'} fontSize="9" fontWeight="700">
                  {a.name.slice(0, 2).toUpperCase()}
                </text>
                <text textAnchor="middle" y="31" fill={a.active ? '#E2E8F0' : '#64748B'} fontSize="9.5" fontWeight="500">
                  {a.name}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Bottom-Left Legend */}
        <div className="absolute bottom-4 left-4 bg-[#0C101B]/90 border border-white/10 rounded-xl p-3 text-xs space-y-1.5">
          <div className="font-semibold text-slate-300 mb-1">Legend</div>
          <div className="flex items-center gap-2 text-emerald-300">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#10B981]" /> Active
          </div>
          <div className="flex items-center gap-2 text-slate-400">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-500" /> Inactive
          </div>
        </div>

        {/* Right-Side Agent Manifest & Delegation Inspector */}
        {selectedAgent && (
          <div className="absolute top-4 right-4 w-80 bg-[#0C101B]/95 backdrop-blur-xl border border-white/15 rounded-2xl p-4 shadow-2xl space-y-3.5 text-xs">
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <div>
                <div className="text-[10px] font-mono text-emerald-400 uppercase">{selectedAgent.div}</div>
                <h3 className="text-sm font-bold text-white">{selectedAgent.name}</h3>
              </div>
              <button
                onClick={() =>
                  setAgents((prev) => prev.map((x) => (x.id === selectedAgent.id ? { ...x, active: !x.active } : x)))
                }
                className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                  selectedAgent.active
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                    : 'bg-slate-800 border-white/10 text-slate-400'
                }`}
              >
                {selectedAgent.active ? 'ACTIVE' : 'INACTIVE'}
              </button>
            </div>

            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">Autonomy Tier</span>
              <span className="font-mono px-2 py-0.5 rounded bg-violet-500/20 text-violet-300 border border-violet-400/30">
                {selectedAgent.tier}
              </span>
            </div>

            <pre className="rounded-xl bg-[#07090F] border border-white/10 p-3 font-mono text-[10.5px] text-emerald-300 overflow-x-auto leading-relaxed">
{`apiVersion: universityos.io/v1
kind: UniversityAgent
metadata:
  id: ${selectedAgent.id}
  division: ${selectedAgent.div}
spec:
  policy_ref: ${activePolicy.code}
  autonomy: "${selectedAgent.tier}"
  gateway: omniroute-v2
  rls_isolation: strict`}
            </pre>

            <button
              onClick={fireDelegation}
              className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center justify-center gap-1.5 shadow-[0_0_16px_rgba(16,185,129,0.35)] transition"
            >
              <Zap className="w-3.5 h-3.5" /> Fire Agent-to-Agent Delegation
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// PAGE 4: POLICY & CI/CD (AUTONOMOUS RULE VERIFICATION & CI/CD PIPELINE)
// ============================================================================

const CAMPUS_SCOPES = [
  'Student Gate',
  'Faculty Roll Call',
  'HOD Escalation',
  'OIE Hall Ticket',
  'Hostel Curfew',
  'RLS Isolation',
];

function PagePolicyCICD() {
  const { activePolicy, selectedYear, pipelineRuns, publishPolicy, outboxLogs } = useCatalog();
  const [selectedRunId, setSelectedRunId] = useState(pipelineRuns[0]?.id);
  const [stageIdx, setStageIdx] = useState(2);
  const [runningPipe, setRunningPipe] = useState(false);

  // Clone & Quorum Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [draftCode, setDraftCode] = useState('JJR35');
  const [draftFrom, setDraftFrom] = useState('2035');
  const [draftTo, setDraftTo] = useState('2040');
  const [draftElig, setDraftElig] = useState('72');
  const [draftCond, setDraftCond] = useState('62');
  const [draftFee, setDraftFee] = useState('2200');
  const [principalSigned, setPrincipalSigned] = useState(false);
  const [sysadminSigned, setSysadminSigned] = useState(false);

  const selectedRun = pipelineRuns.find((r: any) => r.id === selectedRunId) || pipelineRuns[0];

  const runLivePipeline = () => {
    if (runningPipe) return;
    setRunningPipe(true);
    setStageIdx(0);
    [1, 2, 3, 4].forEach((s, i) => {
      setTimeout(() => {
        setStageIdx(s);
        if (s === 4) setRunningPipe(false);
      }, (i + 1) * 650);
    });
  };

  const handleQuorumCommit = () => {
    if (!principalSigned || !sysadminSigned) return;
    publishPolicy({
      id: `pol-${Date.now()}`,
      code: draftCode,
      name: `${draftCode} Autonomous Regulation`,
      effectiveFrom: Number(draftFrom),
      effectiveTo: Number(draftTo),
      eligiblePct: Number(draftElig),
      condonationPct: Number(draftCond),
      condonationFeeInr: Number(draftFee),
      girlsCurfew: '21:30',
      boysCurfew: '22:30',
      status: 'ACTIVE',
    });
    setModalOpen(false);
    setPrincipalSigned(false);
    setSysadminSigned(false);
  };

  const stages = [
    { title: 'Policy Draft', sub: 'Git / DB' },
    { title: 'Policy Linter', sub: 'Passed' },
    { title: 'Dry-Run & Auto Test', sub: 'Current · Passed' },
    { title: 'Quorum Sign-Off', sub: stageIdx >= 3 ? 'Passed' : 'Pending' },
    { title: 'Deploy to Catalog', sub: stageIdx >= 4 ? 'Active' : 'Pending' },
  ];

  return (
    <div className="p-4 lg:p-6 space-y-5 max-w-[1600px] mx-auto">
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Top-Left: Recent Pipelines + Glowing Verification Matrix */}
        <div className="xl:col-span-2 bg-[#0C101B] border border-white/10 rounded-2xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-white">Recent Autonomous Rule & Policy Pipelines</h2>
            <span className="font-mono text-xs text-cyan-400">
              Active: {activePolicy.code} ({selectedYear}) · ≥{activePolicy.eligiblePct}% Safe
            </span>
          </div>

          <div className="space-y-1.5">
            {pipelineRuns.map((run: any) => {
              const active = run.id === selectedRun?.id;
              return (
                <button
                  key={run.id}
                  onClick={() => setSelectedRunId(run.id)}
                  className={`w-full flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs transition ${
                    active
                      ? 'bg-[#111B30] border-cyan-500/60 text-white'
                      : 'bg-[#111726]/60 border-white/5 text-slate-300 hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="font-mono font-bold text-cyan-300">{run.num}</span>
                    <span className="font-medium">{run.title}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px]">
                    <span className="text-slate-400 hidden sm:inline">{run.hash}</span>
                    <span className="text-slate-500">{run.ago}</span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold">
                      {run.status}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Glowing Blue-Bordered Verification Matrix Card */}
          {selectedRun && (
            <div className="rounded-2xl bg-[#0A1122] border-2 border-sky-500/60 shadow-[0_0_24px_rgba(14,165,233,0.18)] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                <div>
                  <div className="text-sm font-bold text-white">
                    Run {selectedRun.num} — {selectedRun.title}
                  </div>
                  <div className="text-[11px] font-mono text-slate-400">
                    Regulation Scope: {selectedRun.regulation} · Zero-Hardcoded JSONLogic Verification
                  </div>
                </div>
                <div className="flex items-center gap-5 font-mono text-xs">
                  <div>
                    <div className="text-[10px] text-slate-400">Total Checks</div>
                    <div className="text-base font-bold text-white">{selectedRun.total}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Passed</div>
                    <div className="text-base font-bold text-emerald-400">{selectedRun.passed}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400">Failed</div>
                    <div className="text-base font-bold text-slate-300">{selectedRun.failed}</div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-bold">
                    {selectedRun.status}
                  </span>
                </div>
              </div>

              {/* 6-Column x 2-Row Green Checkmark Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                {CAMPUS_SCOPES.map((scope) => (
                  <div key={scope} className="space-y-2">
                    <div className="text-[10px] text-center text-slate-400 font-medium truncate">{scope}</div>
                    {[0, 1].map((row) => (
                      <div
                        key={row}
                        className="rounded-xl bg-[#0E182B] border border-emerald-500/25 py-3 flex flex-col items-center justify-center gap-1"
                      >
                        <div className="w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-400 flex items-center justify-center">
                          <Check className="w-4 h-4 text-emerald-400" />
                        </div>
                        <span className="text-[10px] font-mono font-bold text-emerald-400">PASSED</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Top-Right: Coverage Donut + Clone Rule CTA + Activity Feed */}
        <div className="space-y-4">
          <div className="bg-[#0C101B] border border-white/10 rounded-2xl p-4 flex flex-col items-center">
            <div className="w-full flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold text-white">Rule & Policy Coverage</h3>
              <span className="font-mono text-xs text-emerald-400">98%</span>
            </div>
            <svg viewBox="0 0 120 120" className="w-32 h-32">
              <circle cx="60" cy="60" r="46" fill="none" stroke="#1E293B" strokeWidth="12" />
              <circle
                cx="60"
                cy="60"
                r="46"
                fill="none"
                stroke="#10B981"
                strokeWidth="12"
                strokeDasharray="283"
                strokeDashoffset="6"
                strokeLinecap="round"
                transform="rotate(-90 60 60)"
              />
              <text x="60" y="65" textAnchor="middle" fill="#FFFFFF" fontSize="20" fontWeight="700" fontFamily="monospace">
                98%
              </text>
            </svg>
            <button
              onClick={() => setModalOpen(true)}
              className="mt-3 w-full py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-lg transition"
            >
              <Plus className="w-4 h-4" /> Clone & Publish Rule (2026–2050)
            </button>
          </div>

          <div className="bg-[#0C101B] border border-white/10 rounded-2xl p-4 space-y-2.5">
            <h3 className="text-xs font-bold text-white">Recent Autonomous Activity</h3>
            <div className="space-y-2 max-h-48 overflow-y-auto text-xs">
              {outboxLogs.slice(0, 5).map((l: any) => (
                <div key={l.id} className="p-2.5 rounded-xl bg-[#111726] border border-white/5">
                  <div className="flex justify-between font-mono text-[10px]">
                    <span className="text-cyan-400">{l.type}</span>
                    <span className="text-slate-500">{l.time}</span>
                  </div>
                  <div className="text-slate-300 mt-0.5 text-[11px]">{l.detail}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Full-Width Horizontal Live Deployment Pipeline */}
      <div className="bg-[#0C101B] border border-white/10 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Live Deployment Pipeline</h3>
          <button
            onClick={runLivePipeline}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" /> {runningPipe ? 'Running Verification...' : 'Run Verification Pipeline'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 items-center">
          {stages.map((st, idx) => {
            const isCurrent = idx === stageIdx;
            const isDone = idx < stageIdx;
            return (
              <div
                key={st.title}
                className={`rounded-xl p-3.5 border text-center transition ${
                  isCurrent
                    ? 'bg-emerald-500/20 border-emerald-400 shadow-[0_0_20px_rgba(16,185,129,0.3)] text-white'
                    : isDone
                    ? 'bg-[#111726] border-emerald-500/40 text-emerald-300'
                    : 'bg-[#111726]/60 border-white/10 text-slate-400'
                }`}
              >
                <div className="text-xs font-bold">{st.title}</div>
                <div className="text-[11px] font-mono mt-1">{st.sub}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Clone Rule + Two-Person Quorum StepUpModal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl bg-[#0C101B] border border-white/15 shadow-2xl overflow-hidden text-xs">
            <div className="px-5 py-3.5 bg-[#111726] border-b border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-white text-sm">
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                Clone Future Regulation + Two-Person Quorum
              </div>
              <button onClick={() => setModalOpen(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Code</label>
                  <input
                    value={draftCode}
                    onChange={(e) => setDraftCode(e.target.value)}
                    className="w-full bg-[#111726] border border-white/10 rounded-lg px-2.5 py-1.5 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">From Year</label>
                  <input
                    type="number"
                    value={draftFrom}
                    onChange={(e) => setDraftFrom(e.target.value)}
                    className="w-full bg-[#111726] border border-white/10 rounded-lg px-2.5 py-1.5 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">To Year</label>
                  <input
                    type="number"
                    value={draftTo}
                    onChange={(e) => setDraftTo(e.target.value)}
                    className="w-full bg-[#111726] border border-white/10 rounded-lg px-2.5 py-1.5 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Safe Gate %</label>
                  <input
                    type="number"
                    value={draftElig}
                    onChange={(e) => setDraftElig(e.target.value)}
                    className="w-full bg-[#111726] border border-white/10 rounded-lg px-2.5 py-1.5 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Cond. Floor %</label>
                  <input
                    type="number"
                    value={draftCond}
                    onChange={(e) => setDraftCond(e.target.value)}
                    className="w-full bg-[#111726] border border-white/10 rounded-lg px-2.5 py-1.5 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Cond. Fee (₹)</label>
                  <input
                    type="number"
                    value={draftFee}
                    onChange={(e) => setDraftFee(e.target.value)}
                    className="w-full bg-[#111726] border border-white/10 rounded-lg px-2.5 py-1.5 font-mono text-white"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="text-[11px] font-mono text-rose-300">
                  Immutable Meta-Rule: Requires PRINCIPAL + SYSADMIN Signatures
                </div>
                <button
                  onClick={() => setPrincipalSigned((v) => !v)}
                  className={`w-full p-2.5 rounded-xl border flex items-center justify-between ${
                    principalSigned
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-[#111726] border-white/10 text-slate-300'
                  }`}
                >
                  <span>Primary Owner: PRINCIPAL (CAC Chair)</span>
                  <span className="font-mono">{principalSigned ? 'SIGNED ✓' : 'CLICK TO SIGN'}</span>
                </button>
                <button
                  onClick={() => setSysadminSigned((v) => !v)}
                  className={`w-full p-2.5 rounded-xl border flex items-center justify-between ${
                    sysadminSigned
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-[#111726] border-white/10 text-slate-300'
                  }`}
                >
                  <span>Co-Signer: SYSADMIN (Custodian)</span>
                  <span className="font-mono">{sysadminSigned ? 'CO-SIGNED ✓' : 'CLICK TO CO-SIGN'}</span>
                </button>
              </div>
            </div>
            <div className="px-5 py-3 bg-[#111726] border-t border-white/10 flex justify-end gap-2">
              <button onClick={() => setModalOpen(false)} className="px-3 py-1.5 rounded-lg text-slate-400 hover:text-white">
                Cancel
              </button>
              <button
                disabled={!principalSigned || !sysadminSigned}
                onClick={handleQuorumCommit}
                className={`px-4 py-1.5 rounded-lg font-semibold ${
                  principalSigned && sysadminSigned
                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                Commit to Global Catalog
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// PAGE 5: TASK TIMELINE (CODEX-STYLE EXECUTION CHAIN & MICRO-GANTT WATERFALL)
// ============================================================================

const SCENARIOS = [
  {
    id: 'sc-1',
    name: 'Post-Lock Attendance Amendment → Hall Ticket Auto-Unlock',
    taskId: 'task_20261206_001',
    totalSec: '11.67s',
    parallelPct: '28.6%',
    retries: '1x / max 3',
  },
  {
    id: 'sc-2',
    name: '9:00 PM Curfew Breach → Auto-Escalation Watch',
    taskId: 'task_20261206_002',
    totalSec: '6.42s',
    parallelPct: '41.2%',
    retries: '0x / max 3',
  },
  {
    id: 'sc-3',
    name: '3x @agent Abstention → Knowledge Gap Card',
    taskId: 'task_20261206_003',
    totalSec: '8.94s',
    parallelPct: '33.0%',
    retries: '1x / max 3',
  },
  {
    id: 'sc-4',
    name: 'Circular Recall → RAG Vector Tombstone Cascade',
    taskId: 'task_20261206_004',
    totalSec: '5.18s',
    parallelPct: '52.4%',
    retries: '0x / max 3',
  },
];

const TIMELINE_STEPS = [
  { num: '01', label: 'Event Ingress', dur: '120ms', start: 0, width: 5, phase: 'plan', color: 'bg-sky-500' },
  { num: '02', label: 'Policy Resolve', dur: '850ms', start: 5, width: 10, phase: 'plan', color: 'bg-sky-400' },
  { num: '03', label: 'Plan Gen', dur: '2.42s', start: 15, width: 20, phase: 'plan', color: 'bg-indigo-500' },
  { num: '04', label: 'Tool Invoke', dur: '1.35s', start: 35, width: 14, phase: 'exec', color: 'bg-violet-500' },
  { num: '05', label: 'ACID Outbox', dur: '2.88s', start: 49, width: 22, phase: 'exec', color: 'bg-purple-500' },
  { num: '06', label: 'Verify Gate', dur: '1.92s', start: 71, width: 15, phase: 'exec', color: 'bg-fuchsia-500' },
  { num: '07', label: 'Audit & Sync', dur: '850ms', start: 86, width: 9, phase: 'out', color: 'bg-cyan-500' },
  { num: '08', label: 'Final Output', dur: '380ms', start: 95, width: 5, phase: 'out', color: 'bg-emerald-500' },
];

function PageTaskTimeline() {
  const { activePolicy, selectedYear } = useCatalog();
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const [activeStep, setActiveStep] = useState('05');
  const [replaying, setReplaying] = useState(false);

  const scenario = SCENARIOS[scenarioIdx];

  const handleReplay = () => {
    if (replaying) return;
    setReplaying(true);
    TIMELINE_STEPS.forEach((st, i) => {
      setTimeout(() => {
        setActiveStep(st.num);
        if (i === TIMELINE_STEPS.length - 1) setReplaying(false);
      }, i * 320);
    });
  };

  return (
    <div className="p-4 lg:p-6 space-y-5 max-w-[1600px] mx-auto bg-[#070B1A] min-h-[calc(100vh-76px)]">
      {/* Header & Scenario Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Clock className="w-5 h-5 text-cyan-400" />
            AUTOPILOT Execution Chain & Micro-Gantt Waterfall
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Real-time trace under <span className="font-mono text-cyan-300">{activePolicy.code} ({selectedYear})</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={scenarioIdx}
            onChange={(e) => setScenarioIdx(Number(e.target.value))}
            className="bg-[#0F172A] border border-cyan-500/30 rounded-xl px-3 py-2 text-xs text-white"
          >
            {SCENARIOS.map((s, i) => (
              <option key={s.id} value={i}>
                {s.name}
              </option>
            ))}
          </select>
          <span className="font-mono text-[11px] px-2.5 py-2 rounded-xl bg-[#0F172A] border border-white/10 text-slate-300">
            {scenario.taskId}
          </span>
          <button
            onClick={handleReplay}
            className="px-3.5 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center gap-1.5"
          >
            <Play className="w-3.5 h-3.5" /> {replaying ? 'Replaying...' : 'Replay Execution'}
          </button>
        </div>
      </div>

      {/* Phase Brackets + 8-Step Horizontal Execution Flowchart */}
      <div className="bg-[#0B1124] border border-indigo-500/25 rounded-2xl p-5 space-y-4 overflow-x-auto">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-center text-[11px] font-mono">
          <div className="border-b-2 border-sky-500/50 pb-1 text-sky-300">Planning Phase (28.1%)</div>
          <div className="border-b-2 border-violet-500/50 pb-1 text-violet-300">Execution & Verification Phase (61.4%)</div>
          <div className="border-b-2 border-emerald-500/50 pb-1 text-emerald-300">Output & Audit Phase (10.5%)</div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 py-2">
          {TIMELINE_STEPS.map((st, idx) => {
            const isSel = activeStep === st.num;
            return (
              <React.Fragment key={st.num}>
                <button
                  onClick={() => setActiveStep(st.num)}
                  className={`flex-1 rounded-xl p-3 border text-center transition ${
                    isSel
                      ? 'bg-indigo-600/25 border-cyan-400 shadow-[0_0_18px_rgba(6,182,212,0.3)]'
                      : 'bg-[#111933] border-indigo-500/25 hover:border-indigo-400/60'
                  }`}
                >
                  <div className="font-mono text-[10px] text-cyan-400">{st.num}</div>
                  <div className="text-xs font-bold text-white mt-1">{st.label}</div>
                  <div className="text-[10px] text-emerald-400 mt-1">✓ Success</div>
                  <div className="font-mono text-[11px] text-slate-300 mt-1">{st.dur}</div>
                </button>
                {(idx === 2 || idx === 5) && (
                  <div className="w-12 h-12 shrink-0 rotate-45 rounded-lg bg-[#161E3B] border border-violet-400/50 flex items-center justify-center">
                    <span className="-rotate-45 text-[8px] font-mono text-violet-200 text-center leading-tight">
                      {idx === 2 ? 'Tools?' : 'Pass?'}
                    </span>
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Dashed Retry Loop Indicator */}
        <div className="flex items-center justify-center">
          <div className="px-4 py-1 rounded-full border border-dashed border-violet-400/50 bg-violet-500/10 text-[11px] font-mono text-violet-300">
            ↺ Retry Execution Loop (max 3x · Exponential Backoff → DLQ)
          </div>
        </div>

        {/* Clicked Step JSON Payload */}
        <pre className="rounded-xl bg-[#070A16] border border-white/10 p-3 font-mono text-[11px] text-cyan-300 overflow-x-auto">
{`// Step ${activeStep} Telemetry Snapshot (${scenario.taskId})
{ "step": "${activeStep}", "policy": "${activePolicy.code}", "safe_gate_pct": ${activePolicy.eligiblePct}, "rls_tenant": "jntuhcej", "idempotency": "verified", "status": "COMPLETED" }`}
        </pre>
      </div>

      {/* Bottom Split: Micro-Gantt Waterfall + Execution Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Micro-Gantt Waterfall */}
        <div className="lg:col-span-2 bg-[#0B1124] border border-indigo-500/25 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-white">Micro-Gantt Waterfall Timeline</span>
            <div className="flex gap-6 font-mono text-[10px] text-slate-500">
              <span>0s</span>
              <span>3s</span>
              <span>6s</span>
              <span>9s</span>
              <span>12s</span>
            </div>
          </div>

          <div className="space-y-2">
            {TIMELINE_STEPS.map((st) => (
              <div key={st.num} className="grid grid-cols-1 sm:grid-cols-12 items-center gap-2 text-xs">
                <div className="col-span-4 sm:col-span-3 font-mono text-[11px] text-slate-300 truncate">
                  {st.num} {st.label}
                </div>
                <div className="col-span-2 sm:col-span-1 font-mono text-[10px] text-slate-400">{st.dur}</div>
                <div className="col-span-6 sm:col-span-8 h-5 bg-[#111933] rounded relative overflow-hidden">
                  <div
                    className={`h-full rounded ${st.color} opacity-90`}
                    style={{ marginLeft: `${st.start}%`, width: `${st.width}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 3 Stacked Telemetry Stat Cards */}
        <div className="space-y-3">
          <div className="bg-[#0B1124] border border-indigo-500/25 rounded-2xl p-4 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-400">Total Duration</div>
              <div className="text-2xl font-bold font-mono text-cyan-300 mt-0.5">{scenario.totalSec}</div>
            </div>
            <Clock className="w-8 h-8 text-cyan-500/60" />
          </div>

          <div className="bg-[#0B1124] border border-indigo-500/25 rounded-2xl p-4 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-400">Parallel Execution Ratio</div>
              <div className="text-2xl font-bold font-mono text-violet-300 mt-0.5">{scenario.parallelPct}</div>
            </div>
            <svg viewBox="0 0 48 48" className="w-12 h-12">
              <circle cx="24" cy="24" r="18" fill="none" stroke="#1E293B" strokeWidth="5" />
              <circle
                cx="24"
                cy="24"
                r="18"
                fill="none"
                stroke="#8B5CF6"
                strokeWidth="5"
                strokeDasharray="113"
                strokeDashoffset="76"
                transform="rotate(-90 24 24)"
              />
            </svg>
          </div>

          <div className="bg-[#0B1124] border border-indigo-500/25 rounded-2xl p-4 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-400">Retry Count</div>
              <div className="text-2xl font-bold font-mono text-emerald-300 mt-0.5">{scenario.retries}</div>
            </div>
            <RefreshCw className="w-7 h-7 text-emerald-500/60" />
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// PAGE 6: WAVE ORCHESTRATOR (LANTERNA-STYLE MULTI-WAVE AUTONOMOUS DAG)
// ============================================================================

const INITIAL_WAVE_TASKS = [
  { id: 1, wave: 1, name: 'Freeze & Snapshot Active Catalog', role: 'Policy', model: 'OmniRoute Default', files: 'policy_versions, /api/config/catalog', desc: 'Snapshot current JJR23/JJR27 cohorts before wave execution.', deps: [], status: 'completed' },
  { id: 2, wave: 2, name: 'Run Pre-Activation Policy Linter', role: 'Verify', model: 'Reasoning Pro', files: 'tstzrange_lint.py', desc: 'Ensure zero effective-date overlaps or uncovered student cohorts.', deps: [1], status: 'completed' },
  { id: 3, wave: 2, name: 'Compute 120-Student Dry-Run Deltas', role: 'Kernel', model: 'Fast Intent', files: 'json-logic-js', desc: 'Simulate Safe / Condonation / Detained shifts prior to publish.', deps: [1], status: 'completed' },
  { id: 4, wave: 2, name: 'Verify H0201 & Outbox Idempotency', role: 'Verify', model: 'OmniRoute Default', files: 'processed_events, domain_outbox', desc: 'Confirm zero DEAD_LETTER records in outbox queue.', deps: [1], status: 'queued' },
  { id: 5, wave: 3, name: 'Execute Sem N → N+1 Promotion', role: 'Kernel', model: 'Reasoning Pro', files: 'lifecycle_playbooks', desc: 'Promote eligible cohorts and transition graduates to ALUMNI_READONLY.', deps: [2, 3], status: 'queued' },
  { id: 6, wave: 3, name: 'Sync Hall Ticket & Dues Gates', role: 'Policy', model: 'OmniRoute Default', files: 'hall_ticket_gate.sql', desc: 'Unlock verified exam hall tickets across all 7 departments.', deps: [3, 4], status: 'queued' },
  { id: 7, wave: 3, name: 'Archive 8-Yr Cold Cloudflare R2', role: 'Audit', model: 'Fast Intent', files: 'r2_retention_worker.py', desc: 'Export immutable Noted trails & circulars for NAAC/NBA audits.', deps: [4], status: 'queued' },
  { id: 8, wave: 4, name: 'Broadcast @cej_server_bot Digest', role: 'Notify', model: 'Fast Intent', files: 'telegram_dispatch.py', desc: 'Notify Principal, HODs, and OIE with verified wave summary.', deps: [5, 6, 7], status: 'queued' },
];

const ROLE_BADGE_COLORS: Record<string, string> = {
  Policy: 'bg-violet-500/20 text-violet-300 border-violet-500/30',
  Kernel: 'bg-sky-500/20 text-sky-300 border-sky-500/30',
  Verify: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30',
  Audit: 'bg-amber-500/20 text-amber-300 border-amber-500/30',
  Notify: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30',
};

function PageWaveOrchestrator() {
  const { activePolicy, selectedYear, pushLog } = useCatalog();
  const [tasks, setTasks] = useState(INITIAL_WAVE_TASKS);
  const [selectedId, setSelectedId] = useState(1);
  const [initiative, setInitiative] = useState('Annual Rollover 2026→2027');
  const [executing, setExecuting] = useState(false);

  const selectedTask = tasks.find((t) => t.id === selectedId) || tasks[0];
  const completedCount = tasks.filter((t) => t.status === 'completed').length;
  const estCost = (completedCount * 0.042).toFixed(3);

  const startWaveExecution = () => {
    if (executing) return;
    setExecuting(true);
    pushLog('WAVE_START', `Started autonomous wave execution for "${initiative}" (${activePolicy.code})`);

    const waves = [1, 2, 3, 4];
    waves.forEach((w, idx) => {
      setTimeout(() => {
        setTasks((prev) => prev.map((t) => (t.wave === w ? { ...t, status: 'running' } : t)));
      }, idx * 900);
      setTimeout(() => {
        setTasks((prev) => prev.map((t) => (t.wave === w ? { ...t, status: 'completed' } : t)));
        if (w === 4) {
          setExecuting(false);
          pushLog('WAVE_COMPLETE', `All 4 waves completed cleanly for "${initiative}"`);
        }
      }, idx * 900 + 650);
    });
  };

  const addTask = () => {
    const nextId = Math.max(0, ...tasks.map((t) => t.id)) + 1;
    const newTask = {
      id: nextId,
      wave: 4,
      name: `Custom Autonomous Task #${nextId}`,
      role: 'Kernel',
      model: 'OmniRoute Default',
      files: 'autopilot_worker.py',
      desc: 'Dynamically appended autonomous DAG task.',
      deps: [7],
      status: 'queued',
    };
    setTasks((prev) => [...prev, newTask]);
    setSelectedId(nextId);
  };

  const updateTask = (field: string, val: any) => {
    setTasks((prev) => prev.map((t) => (t.id === selectedId ? { ...t, [field]: val } : t)));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 min-h-[calc(100vh-76px)] bg-[#090B10] text-xs">
      {/* Col 1: Far-Left Projects & Initiatives Sidebar */}
      <div className="lg:col-span-2 bg-[#0C0F17] border-b lg:border-b-0 lg:border-r border-white/10 p-3.5 space-y-5">
        <div>
          <div className="text-[10px] font-mono uppercase text-slate-500 mb-2">Projects</div>
          <div className="flex items-center gap-2 p-2 rounded-lg bg-white/5 text-white font-semibold">
            <Folder className="w-3.5 h-3.5 text-violet-400" /> universityos-cej
          </div>
        </div>

        <div>
          <div className="text-[10px] font-mono uppercase text-slate-500 mb-2">Initiatives</div>
          <div className="space-y-1">
            {['Annual Rollover 2026→2027', 'JJR27 Regulation Migration', 'NAAC 8-Yr R2 Audit Pack'].map((init) => (
              <button
                key={init}
                onClick={() => setInitiative(init)}
                className={`w-full text-left p-2 rounded-lg transition ${
                  initiative === init ? 'bg-violet-600/25 border border-violet-500/40 text-white' : 'text-slate-400 hover:bg-white/5'
                }`}
              >
                <div className="font-medium truncate">{init}</div>
                <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                  {completedCount}/{tasks.length} completed
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Vertical Phase Stepper */}
        <div>
          <div className="text-[10px] font-mono uppercase text-slate-500 mb-2">Phases</div>
          <div className="space-y-2">
            {[
              { n: 1, l: 'Spec', done: true },
              { n: 2, l: 'Strategy', done: true },
              { n: 3, l: 'Tasks', active: true },
              { n: 4, l: 'Agents', done: completedCount === tasks.length },
              { n: 5, l: 'Review', done: false },
            ].map((p) => (
              <div key={p.n} className="flex items-center gap-2">
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                    p.done
                      ? 'bg-violet-600 text-white'
                      : p.active
                      ? 'bg-violet-500/20 border border-violet-400 text-violet-300'
                      : 'bg-slate-800 text-slate-500'
                  }`}
                >
                  {p.done ? '✓' : p.n}
                </span>
                <span className={p.active || p.done ? 'text-white font-medium' : 'text-slate-500'}>{p.l}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Col 2: Center Wave DAG Canvas */}
      <div className="lg:col-span-5 p-4 border-b lg:border-b-0 lg:border-r border-white/10 space-y-4 overflow-y-auto">
        <div className="flex items-center justify-between">
          <button
            onClick={addTask}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200"
          >
            <Plus className="w-3.5 h-3.5 text-violet-400" /> Add Task
          </button>
          <span className="font-mono text-slate-400">
            {tasks.length} tasks · {activePolicy.code} ({selectedYear})
          </span>
        </div>

        {[1, 2, 3, 4].map((waveNum) => {
          const waveTasks = tasks.filter((t) => t.wave === waveNum);
          if (waveTasks.length === 0) return null;
          return (
            <div key={waveNum} className="space-y-2">
              <div className="flex items-center gap-2">
                <div className="h-px flex-1 bg-white/10" />
                <span className="text-[10px] font-mono uppercase tracking-widest text-slate-500">
                  {waveNum === 1 ? 'INDEPENDENT' : `WAVE ${waveNum}`}
                </span>
                <div className="h-px flex-1 bg-white/10" />
              </div>

              <div className={`grid gap-2.5 ${waveTasks.length > 1 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 max-w-sm mx-auto'}`}>
                {waveTasks.map((t) => {
                  const isSel = t.id === selectedId;
                  return (
                    <button
                      key={t.id}
                      onClick={() => setSelectedId(t.id)}
                      className={`text-left p-3 rounded-xl border transition ${
                        isSel
                          ? 'bg-[#161329] border-violet-500 shadow-[0_0_16px_rgba(139,92,246,0.3)]'
                          : 'bg-[#111521] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-mono text-[10px] text-slate-400">#{t.id}</span>
                        <span
                          className={`w-2 h-2 rounded-full ${
                            t.status === 'completed'
                              ? 'bg-emerald-400'
                              : t.status === 'running'
                              ? 'bg-amber-400 animate-ping'
                              : 'bg-slate-600'
                          }`}
                        />
                      </div>
                      <div className="font-semibold text-white leading-snug">{t.name}</div>
                      <div className="mt-2 flex items-center justify-between">
                        <span className={`text-[10px] px-2 py-0.5 rounded border ${ROLE_BADGE_COLORS[t.role] || ROLE_BADGE_COLORS.Kernel}`}>
                          {t.role}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500">{t.status}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Col 3: Right-Center Task Inspector */}
      <div className="lg:col-span-3 p-4 border-b lg:border-b-0 lg:border-r border-white/10 space-y-3.5 bg-[#0B0E16]">
        {selectedTask && (
          <>
            <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
              <span className="text-sm font-bold text-white">Task #{selectedTask.id}</span>
              <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white/5 text-slate-300 uppercase">
                {selectedTask.status}
              </span>
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Name</label>
              <input
                value={selectedTask.name}
                onChange={(e) => updateTask('name', e.target.value)}
                className="w-full bg-[#111726] border border-white/10 rounded-lg px-2.5 py-1.5 text-white"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Description</label>
              <textarea
                rows={3}
                value={selectedTask.desc}
                onChange={(e) => updateTask('desc', e.target.value)}
                className="w-full bg-[#111726] border border-white/10 rounded-lg px-2.5 py-1.5 text-slate-200"
              />
            </div>

            <div>
              <label className="block text-slate-400 mb-1">Target Files / Tables</label>
              <input
                value={selectedTask.files}
                onChange={(e) => updateTask('files', e.target.value)}
                className="w-full bg-[#111726] border border-white/10 rounded-lg px-2.5 py-1.5 font-mono text-[11px] text-cyan-300"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-slate-400 mb-1">Role</label>
                <select
                  value={selectedTask.role}
                  onChange={(e) => updateTask('role', e.target.value)}
                  className="w-full bg-[#111726] border border-white/10 rounded-lg px-2 py-1.5 text-white"
                >
                  {['Policy', 'Kernel', 'Verify', 'Notify', 'Audit'].map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Model Override</label>
                <select
                  value={selectedTask.model}
                  onChange={(e) => updateTask('model', e.target.value)}
                  className="w-full bg-[#111726] border border-white/10 rounded-lg px-2 py-1.5 text-white"
                >
                  <option value="OmniRoute Default">OmniRoute Default</option>
                  <option value="Reasoning Pro">Reasoning Pro</option>
                  <option value="Fast Intent">Fast Intent</option>
                </select>
              </div>
            </div>

            <button
              onClick={() => {
                if (tasks.length <= 1) return;
                setTasks((prev) => prev.filter((t) => t.id !== selectedTask.id));
                setSelectedId(tasks.find((t) => t.id !== selectedTask.id)?.id || 1);
              }}
              className="w-full py-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 font-semibold flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete Task
            </button>
          </>
        )}
      </div>

      {/* Col 4: Far-Right Run Control Panel */}
      <div className="lg:col-span-2 p-4 bg-[#0C0F17] flex flex-col justify-between space-y-5">
        <div className="space-y-4">
          <div>
            <div className="text-[10px] font-mono uppercase text-slate-500 mb-1">Phase</div>
            <div className="px-2.5 py-1.5 rounded-lg bg-violet-500/15 border border-violet-500/30 text-violet-300 font-semibold">
              {executing ? 'Waves Executing...' : completedCount === tasks.length ? 'Completed ✓' : 'Tasks (Ready)'}
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span className="text-slate-400">Tasks</span>
              <span className="font-mono text-white">
                {completedCount}/{tasks.length} completed
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-violet-500 transition-all duration-500"
                style={{ width: `${(completedCount / tasks.length) * 100}%` }}
              />
            </div>
          </div>

          <div>
            <div className="text-[10px] font-mono uppercase text-slate-500 mb-1">Est. OmniRoute Cost</div>
            <div className="font-mono text-lg font-bold text-emerald-400">${estCost}</div>
          </div>

          <div className="space-y-1.5 pt-2 border-t border-white/10 text-[11px]">
            <div className="text-[10px] font-mono uppercase text-slate-500">Configuration</div>
            {[
              ['Model', 'OmniRoute Hybrid'],
              ['Approval', 'Quorum Guarded'],
              ['Worktrees', 'Edge Isolated'],
              ['Max Agents', '6'],
              ['Permissions', 'Autonomous'],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between">
                <span className="text-slate-500">{k}</span>
                <span className="font-mono text-slate-200">{v}</span>
              </div>
            ))}
          </div>
        </div>

        <button
          onClick={startWaveExecution}
          className="w-full py-2.5 px-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-bold flex items-center justify-center gap-1.5 shadow-[0_0_20px_rgba(139,92,246,0.4)] transition"
        >
          {executing ? 'Executing Waves...' : 'Start Execution →'}
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// 5. GLOBAL SHELL & TOP COMMAND BAR
// ============================================================================

const PAGES = [
  { id: 'arch3d', label: '3D Architecture', icon: Box },
  { id: 'mesh3d', label: 'Neural Mesh 3D', icon: Cpu },
  { id: 'agents', label: 'Agent Mesh', icon: Network },
  { id: 'cicd', label: 'Policy & CI/CD', icon: GitBranch },
  { id: 'timeline', label: 'Task Timeline', icon: Clock },
  { id: 'waves', label: 'Wave Orchestrator', icon: Layers },
];

function ControlStudioShell() {
  const { selectedYear, setSelectedYear, activePolicy, catalogVersion } = useCatalog();
  const [page, setPage] = useState('arch3d');

  const renderPage = () => {
    switch (page) {
      case 'arch3d':
        return <PageArchitecture3D />;
      case 'mesh3d':
        return <PageNeuralMesh3D />;
      case 'agents':
        return <PageAgentMesh />;
      case 'cicd':
        return <PagePolicyCICD />;
      case 'timeline':
        return <PageTaskTimeline />;
      case 'waves':
        return <PageWaveOrchestrator />;
      default:
        return <PageArchitecture3D />;
    }
  };

  return (
    <div className="w-full h-full overflow-hidden bg-[#07090F] text-slate-100 flex flex-col font-sans">
      {/* Global Top Command Bar */}
      <header className="sticky top-0 z-40 bg-[#0A0E18]/95 backdrop-blur-md border-b border-white/10 px-3 lg:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Logo */}
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center text-white font-bold text-xs shadow-lg">
            U
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold tracking-tight text-white">UniversityOS · AUTOPILOT</span>
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-mono text-emerald-300">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> LIVE
            </span>
          </div>
        </div>

        {/* 6 Page Navigation Tabs */}
        <nav className="flex items-center gap-1 overflow-x-auto max-w-full py-0.5">
          {PAGES.map((p) => {
            const Icon = p.icon;
            const active = page === p.id;
            return (
              <button
                key={p.id}
                onClick={() => setPage(p.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition border ${
                  active
                    ? 'bg-indigo-600/25 border-indigo-400/60 text-white shadow-sm'
                    : 'bg-transparent border-transparent text-slate-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-cyan-400' : 'text-slate-500'}`} />
                {p.label}
              </button>
            );
          })}
        </nav>

        {/* Global Autonomous Time-Travel Year Slider + Active Regulation Pill */}
        <div className="flex items-center gap-2.5 text-xs">
          <div className="flex items-center gap-2 bg-[#111726] border border-white/10 rounded-xl px-2.5 py-1">
            <Clock className="w-3.5 h-3.5 text-cyan-400" />
            <input
              type="range"
              min={2026}
              max={2050}
              value={selectedYear}
              onChange={(e) => setSelectedYear(Number(e.target.value))}
              className="w-20 sm:w-24 accent-cyan-400"
            />
            <span className="font-mono font-bold text-white w-9">{selectedYear}</span>
          </div>
          <span className="font-mono text-[11px] px-2.5 py-1 rounded-lg bg-violet-500/20 border border-violet-400/40 text-violet-200 font-semibold">
            {activePolicy.code}
          </span>
          <span className="hidden xl:inline-block font-mono text-[10px] px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-400">
            Catalog v1.0.{catalogVersion}
          </span>
        </div>
      </header>

      {/* Active Dashboard Page */}
      <main className="flex-1">{renderPage()}</main>
    </div>
  );
}

export default function App() {
  return (
    <CatalogProvider>
      <ControlStudioShell />
    </CatalogProvider>
  );
}